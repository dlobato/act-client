# Tasks

## 1. Session and requests

- [ ] 1.1 Implement the HTTPS request transport and add the Node.js test command. Test tenant URL rejection, redirects, status failures, and malformed JSON.
- [ ] 1.2 Implement authentication and logout with private credentials. Test login payloads, bearer headers, invalid tokens, token clearing, and credential redaction.
- [ ] 1.3 Add request timeouts and caller cancellation. Test cancellation before requests, during fetch, and during response body reads.
- [ ] 1.4 Add shared pagination. Test multiple pages, changed page sizes, missing totals, empty results, invalid metadata, and preserved filters.
- [ ] 1.5 Document connection setup, cancellation, HTTP errors, and custom certificate authorities. Compile the documented connection example.

## 2. Side panel API support

- [ ] 2.1 Implement lab lists and details with state constants. Test filter encoding, Ready as zero, resource ID handling, and empty IDs.
- [ ] 2.2 Implement lab creation, updates, deletion, and lifecycle actions. Test wire payloads, empty descriptions, omitted fields, action paths, and no automatic retries.
- [ ] 2.3 Implement existing topology lists and details. Test filters, zero device counts, and preservation of topology filenames for lab creation.
- [ ] 2.4 Implement individual operation retrieval. Test incomplete operations and completed failures without automatic polling.
- [ ] 2.5 Document the future side panel flow from topology selection through operation refresh. Compile examples and make sure that runtime imports exclude VS Code.

## 3. Integration validation

- [ ] 3.1 Run the full offline test suite, type analysis, build, and strict OpenSpec validation. Record the commands and results.
- [ ] 3.2 Inspect an npm package preview and import the built entry point. Make sure that exports and declarations resolve and development artifacts stay excluded.

## Workflow follow-up

- Review the implementation before archiving this change.
- Keep live tenant tests separate and require an authorized tenant before those tests.
