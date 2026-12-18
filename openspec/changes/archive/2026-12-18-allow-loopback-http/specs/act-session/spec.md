# Spec Delta

## ADDED Requirements

### Requirement: Loopback development tenants

The client SHALL accept plain HTTP only when the tenant host is exactly `localhost`, `127.0.0.1`, or `[::1]`.
It SHALL reject plain HTTP for every other host and SHALL use HTTPS for a tenant without a scheme.

#### Scenario: Local development server

- **WHEN** the caller supplies `http://localhost:8443`
- **THEN** the client sends requests to `http://localhost:8443/rest/v1`

#### Scenario: Remote plain HTTP tenant

- **WHEN** the caller supplies `http://act.example.test`
- **THEN** the client rejects the tenant before sending a request
