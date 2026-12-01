# ACT topologies

## Purpose

Let the future ACTuator side panel list and inspect existing ACT topologies when a user creates a lab.

## ADDED Requirements

### Requirement: Existing topology retrieval

The client MUST retrieve paginated topologies from `GET /rest/v1/topologies` and individual records from `GET /rest/v1/topologies/{id}`.
List filters MUST support `name`, `created_by`, `topology_pathname`, `diagram_pathname`, and `device_count`.

#### Scenario: Select a topology for lab creation

- WHEN the caller retrieves existing topologies
- THEN the client returns their records and preserves `topology_pathname` for a later lab creation request

#### Scenario: Zero devices

- WHEN the caller filters topologies with device count zero
- THEN the client includes `device_count=0` in the request

### Requirement: Read-only topology access

Topology retrieval MUST NOT create, modify, or delete ACT topologies.

#### Scenario: Refresh the available topologies

- WHEN the caller refreshes the topology list
- THEN the client sends GET requests without topology mutations or diagram uploads
