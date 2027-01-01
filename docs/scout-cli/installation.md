---
title: Installation
sidebar_label: Installation
sidebar_position: 2
description:
  Install the Scout CLI with Homebrew on macOS and Linux, or with WinGet on
  Windows (x64 and ARM64), then verify the install and keep it up to date.
keywords:
  - scout cli install
  - scout cli setup
  - scout cli download
  - homebrew scout
  - winget scout
  - scout cli windows
  - opentelemetry cli install
---

# Installation

## Prerequisites

- **macOS**, **Linux**, or **Windows**
- A terminal with shell access

## Install with Homebrew (macOS / Linux)

```bash
brew install base-14/tap/scout
```

To upgrade later:

```bash
brew upgrade base-14/tap/scout
```

## Install with WinGet (Windows)

Run this in PowerShell or Command Prompt:

```powershell
winget install Base14.Scout
```

WinGet picks the right build for your machine, x64 or ARM64. Use the full
ID `Base14.Scout`, since other packages also match `scout`. Open a new
terminal after installing so the `scout` command is found.

WinGet comes with Windows 11 and recent Windows 10. If `winget` is not
available, install
[App Installer](https://apps.microsoft.com/detail/9NBLGGH4NNS1) from the
Microsoft Store.

To upgrade later:

```powershell
winget upgrade Base14.Scout
```

## Verify

```bash
scout --version
```

## Next Steps

- **Platform users** — [Authenticate with Scout](./scout-access/login.md) to start
  querying telemetry data
- **Open-source users** — [Generate an OTel Collector config](./otel-config/config-init.md)
  to get started without a backend
