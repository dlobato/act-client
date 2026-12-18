import { ensureLabRunning } from "./lab-lifecycle.js";
import { waitForOperation } from "./operation-wait.js";
import { list } from "./pagination.js";
import { request } from "./request.js";

/** What a request carries besides its method, path, and options. The session token is used unless one is given. */
interface RequestContent {
  body?: ACTRecord | undefined;
  query?: URLSearchParams | undefined;
  token?: string | null | undefined;
}
import type {
  ACTRecord,
  RequestOptions,
  WaitForOperationOptions,
  ACTClientOptions,
  SessionMetadata,
  ListOptions,
  LabFilters,
  TopologyFilters,
  CreateLabRequest,
  UpdateLabRequest,
  CreateTopologyRequest,
  UpdateTopologyRequest,
  EnsureLabRunningOptions,
} from "./types.js";
import { ACTError } from "./errors.js";
import { nonemptyString, isRecord, resourcePath, tenantUrl, timeoutValue } from "./validation.js";

export class ACTClient {
  #baseUrl: string;
  #apiKey: string;
  #fetch: typeof globalThis.fetch;
  #timeoutMs: number;
  #token: string | undefined;
  #sessionVersion = 0;
  #labWorkflows = new Set<AbortController>();

  constructor(options: ACTClientOptions) {
    this.#baseUrl = tenantUrl(options.baseUrl);
    if (!nonemptyString(options.apiKey)) throw new TypeError("An API key is required");
    this.#apiKey = options.apiKey;
    this.#timeoutMs = timeoutValue(options.timeoutMs === undefined ? 90_000 : options.timeoutMs);
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async connect(options: RequestOptions = {}): Promise<SessionMetadata> {
    const version = ++this.#sessionVersion;
    for (const workflow of this.#labWorkflows) workflow.abort();
    this.#token = undefined;
    const data = await this.#request("POST", "/auth/login", options, { body: { api_key: this.#apiKey }, token: null });
    if (version !== this.#sessionVersion) throw new ACTError("session", "POST", "/auth/login");
    if (!data || !nonemptyString(data.token)) throw new ACTError("response", "POST", "/auth/login");
    this.#token = data.token;
    const session: SessionMetadata = {};
    if (nonemptyString(data.user_name)) session.user_name = data.user_name;
    if (typeof data.expiration === "number" && Number.isFinite(data.expiration)) session.expiration = data.expiration;
    return session;
  }

  async disconnect(options: RequestOptions = {}): Promise<void> {
    const token = this.#token;
    this.#token = undefined;
    ++this.#sessionVersion;
    for (const workflow of this.#labWorkflows) workflow.abort();
    await this.#request("POST", "/auth/logout", options, { token });
  }

  listLabs(filters: LabFilters = {}, options: ListOptions = {}): Promise<ACTRecord[]> {
    return this.#list(
      "/labs",
      {
        name: filters.name,
        user: filters.user,
        topology_definition: filters.topology_definition,
        state: filters.state,
      },
      options,
    );
  }

  async getLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("labs", id), options);
  }

  async createLab(input: CreateLabRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    if (!nonemptyString(input.name) || !nonemptyString(input.topology_definition)) {
      throw new TypeError("A lab name and topology definition are required");
    }
    const description = input.description === undefined ? "" : input.description;
    if (typeof description !== "string") throw new TypeError("The lab description must be a string");
    return this.#request("POST", "/labs", options, {
      body: {
        name: input.name,
        description,
        topology_definition: input.topology_definition,
      },
    });
  }

  async updateLab(id: string, input: UpdateLabRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    const path = resourcePath("labs", id);
    const body: ACTRecord = {};
    if (input.name !== undefined) {
      if (!nonemptyString(input.name)) throw new TypeError("The lab name must be a nonempty string");
      body.name = input.name;
    }
    if (input.description !== undefined) {
      if (typeof input.description !== "string") throw new TypeError("The lab description must be a string");
      body.description = input.description;
    }
    if (Object.keys(body).length === 0) throw new TypeError("A lab update requires a name or description");
    return this.#request("PATCH", path, options, { body });
  }

  async deleteLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("DELETE", resourcePath("labs", id), options);
  }

  async deployLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/deploy`, options);
  }

  async undeployLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/undeploy`, options);
  }

  async startLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/start`, options);
  }

  async stopLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/stop`, options);
  }

  async ensureLabRunning(id: string, options: EnsureLabRunningOptions): Promise<ACTRecord> {
    return ensureLabRunning(id, options, this.#timeoutMs, () => {
      const version = this.#sessionVersion;
      const token = this.#token;
      const connection = new AbortController();
      return {
        connection,
        isCurrent: () => version === this.#sessionVersion && token !== undefined,
        request: (method, path, requestOptions) => this.#request(method, path, requestOptions, { token }),
        register: () => {
          this.#labWorkflows.add(connection);
        },
        release: () => {
          this.#labWorkflows.delete(connection);
        },
      };
    });
  }

  listTopologies(filters: TopologyFilters = {}, options: ListOptions = {}): Promise<ACTRecord[]> {
    return this.#list(
      "/topologies",
      {
        name: filters.name,
        created_by: filters.created_by,
        topology_pathname: filters.topology_pathname,
        diagram_pathname: filters.diagram_pathname,
        device_count: filters.device_count,
      },
      options,
    );
  }

  async getTopology(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("topologies", id), options);
  }

  async createTopology(input: CreateTopologyRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    if (!nonemptyString(input.name) || !isRecord(input.file)) {
      throw new TypeError("A topology name and document object are required");
    }
    const description = input.description === undefined ? "" : input.description;
    if (typeof description !== "string") throw new TypeError("The topology description must be a string");
    return this.#request("POST", "/topologies", options, {
      body: { name: input.name, description, file: input.file },
    });
  }

  async updateTopology(
    id: string,
    input: UpdateTopologyRequest,
    options: RequestOptions = {},
  ): Promise<ACTRecord | undefined> {
    const path = resourcePath("topologies", id);
    if (!isRecord(input) || !isRecord(input.file)) throw new TypeError("A topology document object is required");
    return this.#request("PATCH", path, options, { body: { file: input.file } });
  }

  async deleteTopology(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("DELETE", resourcePath("topologies", id), options);
  }

  async getOperation(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("operations", id), options);
  }

  async waitForOperation(id: string, options: WaitForOperationOptions = {}): Promise<ACTRecord> {
    return waitForOperation(id, options, this.#timeoutMs, (target, requestOptions) =>
      this.getOperation(target, requestOptions),
    );
  }

  async #list(path: string, filters: ACTRecord, options: ListOptions): Promise<ACTRecord[]> {
    return list(path, filters, options, (query) => this.#request("GET", path, options, { query }));
  }

  async #request(
    method: string,
    path: string,
    options: RequestOptions,
    { body, query, token = this.#token }: RequestContent = {},
  ): Promise<ACTRecord | undefined> {
    return request(
      { baseUrl: this.#baseUrl, fetch: (input, init) => this.#fetch(input, init), defaultTimeoutMs: this.#timeoutMs },
      { method, path, options, token, body, query },
    );
  }
}
