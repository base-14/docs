---
title: Capo FAQ
sidebar_label: FAQ
sidebar_position: 9
description:
  Answers to common questions about Capo, the OpenTelemetry Collector fleet
  manager at capo.base14.io.
keywords: [capo faq, opamp fleet management faq, collector configuration faq]
---

# Capo FAQ

## FAQ

### Do I need Scout to use Capo?

No. Capo manages OpenTelemetry Collectors whatever backend they send to. In a
Scout account the same fleet also appears in Scout's Console.

### Which collectors can Capo manage?

Any OpenTelemetry Collector run under the OpAMP Supervisor can report to Capo
and take configurations from it. A collector that runs only the `opamp`
extension reports its health and configuration but can't be changed, because
applying a configuration means restarting it.

### What happens to a collector if Capo is unreachable?

It keeps running its last configuration. The Supervisor reconnects when Capo is
back. On Kubernetes, Scout Operator can also recover a collector's last applied
configuration at pod start.

### Why does a collector run components I never assigned?

The Supervisor merges what Capo assigns with the collector's own configuration
files. Capo lists those components as coming from its local configuration.

### Can an AI agent change my collectors without asking?

Only as you could. With approval on, its changes wait for an admin. With it
off, they apply at once, like yours; agents are told to ask you first. Agents
can never approve, reject, restart or change settings.

### How do I raise my limits?

Contact base14 support.
