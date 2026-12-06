# act-package Specification

## Purpose

Define how consumers install the public ACT library, TypeScript declarations, and CLI from source or an npm archive.

## Requirements

### Requirement: Installation from Git

The package SHALL support npm installation from GitHub `main` with lifecycle scripts enabled, without a published npm release or committed compiled output.

#### Scenario: Clean Git installation

- **WHEN** npm installs a Git revision with no `dist/` or `node_modules/` directories
- **THEN** npm builds the JavaScript and TypeScript declarations before installing the package
- **AND** the consumer can import the public runtime exports, compile against the declarations, and run `act --help`
- **AND** the installed API includes `ACTClient.updateTopology` and `getTopologyValidationFailure`

### Requirement: npm archive compatibility

The package SHALL retain its public entry points and compiled archive contents for npm packaging and publication.

#### Scenario: Package an archive

- **WHEN** a contributor runs `npm pack` with development dependencies installed and lifecycle scripts enabled
- **THEN** npm builds the package before creating the archive
- **AND** the archive contains only package metadata, `README.md`, `LICENSE`, and compiled files under `dist/`
- **AND** an installed archive supplies the public runtime exports, TypeScript declarations, and CLI without a consumer build

### Requirement: Development installation

The package SHALL retain Husky setup when npm prepares a source checkout and SHALL also build the package.

#### Scenario: Install development dependencies

- **WHEN** a contributor runs `npm ci` in a source checkout
- **THEN** npm prepares Husky and builds the JavaScript and TypeScript declarations
