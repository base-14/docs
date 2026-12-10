---
title: OTTL functions reference with examples
sidebar_label: OTTL Functions Reference
sidebar_position: 0
description:
  Every OTTL function in one page - editors, converters, contexts, where
  clauses, and copy-paste OpenTelemetry Collector YAML examples.
keywords:
  - ottl functions
  - ottl
  - opentelemetry transformation language
  - ottl reference
  - ottl converter functions
  - ottl editor functions
  - ottl examples
  - otel collector transform
  - ottl playground
---

# OTTL functions reference

OTTL (OpenTelemetry Transformation Language) is the built-in language for
modifying spans, metrics, and logs inside the OpenTelemetry Collector. OTTL
functions fall into two categories: editors that change data in place and
converters that return computed values.

This reference covers every OTTL function with working Collector YAML
configs — editors like `set`, `delete_key`, and `flatten`; converters like
`ParseJSON`, `SHA256`, and `IsMatch`; plus ready-to-use recipes for PII
redaction, span normalization, and noise filtering. OTTL powers the
[transform processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/transformprocessor)
and [filter processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/filterprocessor).
To try a statement before you deploy it, paste it into the
[OTTL Playground](#ottl-playground).

_Verified against opentelemetry-collector-contrib v0.166.0 on December 10,
2026._

## What is OTTL?

OTTL, the OpenTelemetry Transformation Language, is a small language for
reading and changing telemetry while it passes through the OpenTelemetry
Collector. You write one-line statements such as
`set(span.attributes["env"], "prod") where span.name == "checkout"`, and
the Collector runs them against every span, metric data point or log record
in the pipeline. There is no separate script runtime to deploy: OTTL is
parsed when the Collector starts, so a typo shows up as a startup error,
not as bad data.

A statement has up to three parts. An **editor** such as `set`,
`delete_key` or `replace_pattern` changes the data. **Converters** such as
`ParseJSON`, `SHA256` or `Concat` compute values for the editor to use.
An optional **`where` clause** decides which records the statement applies
to. A condition on its own, without an editor, is also valid OTTL, which is
how the filter processor uses it.

Four Collector components accept OTTL:

- the **transform processor**, to modify data;
- the **filter processor**, to drop data that matches a condition;
- the **tail sampling processor**, to choose which traces to keep;
- the **routing connector**, to send data to different pipelines.

OTTL has no `delete()` function. To drop whole spans, logs or metrics,
put the condition in the filter processor; see
[Dropping records](#dropping-records-use-the-filter-processor).

Since contrib v0.164.0, OTTL is **stable** for traces, metrics and logs. The
standard functions on this page are frozen: their names and arguments won't
change in a backward-incompatible way within OTTL 1.x. New functions start
as experimental, outside that guarantee, and only parse when a feature gate
is turned on. Profiles support is still in development.

## OTTL stability by component

Stability as declared in each component's metadata at contrib v0.166.0.

| Component | Traces | Metrics | Logs | Profiles |
| --- | --- | --- | --- | --- |
| OTTL language (`pkg/ottl`) and standard functions | Stable | Stable | Stable | Development |
| Transform processor | Beta | Beta | Beta | Development |
| Filter processor | Alpha | Alpha | Alpha | Development |
| [Lambda converters](#experimental-lambda-converters) (`All`, `Any`, `Filter`, `Find`, `MapEach`, `MapKeys`, `Reduce`, `When`) | Alpha | Alpha | Alpha | Not covered |

The lambda converters only parse when the `ottl.functions.enableLambda`
feature gate is on.

The language being stable doesn't make every processor that uses it stable.
The transform processor's config format can still change between releases,
so read the release notes when you upgrade the Collector.

## How OTTL Functions Work

An OTTL statement has three parts:

```text
<editor>(<args>) where <condition>
```

- **Editors** modify data in place (set a field, delete a key, flatten a map)
- **Converters** are pure functions that return a value (parse JSON, compute
  a hash, check a type)
- **Conditions** use `where` clauses with converters to control when a
  statement runs

```yaml
processors:
  transform:
    trace_statements:
      - context: span
        statements:
          # Editor: set span name from an attribute
          - set(name, attributes["http.route"]) where attributes["http.route"] != nil
          # Editor + Converter: hash a user ID
          - set(attributes["user.id"], SHA256(attributes["user.id"]))
```

## Contexts

OTTL operates within signal-specific contexts. Each context determines which
fields (paths) you can read and write.

| Signal | Contexts | Key Paths |
| ------ | -------- | --------- |
| Traces | resource, scope, span, spanevent | `name`, `attributes`, `status`, `kind`, `trace_id`, `span_id`, `start_time_unix_nano`, `end_time_unix_nano`, `events`, `links` |
| Metrics | resource, scope, metric, datapoint | `metric.name`, `metric.type`, `attributes`, `value_int`, `value_double`, `start_time_unix_nano`, `time_unix_nano` |
| Logs | resource, scope, log | `body`, `severity_text`, `severity_number`, `attributes`, `trace_id`, `span_id`, `time_unix_nano` |

All contexts can also access `resource.attributes` and
`instrumentation_scope.name`.

### Context Hierarchy

Statements in a lower context can read fields from higher contexts:

```text
resource → scope → span/metric/log → spanevent/datapoint
```

A `span` statement can read `resource.attributes["service.name"]`, but a
`resource` statement cannot read individual span fields.

---

## Editor Functions

OTTL editor functions transform telemetry data in place. Each runs as a
standalone statement in the transform processor.

### set

Assigns a value to a field. The most commonly used OTTL function.

```yaml
statements:
  - set(attributes["environment"], "production")
  - set(name, attributes["http.route"]) where attributes["http.route"] != nil
  - set(status.code, STATUS_CODE_ERROR) where attributes["http.response.status_code"] >= 500
```

### Dropping records: use the filter processor

OTTL has no `delete()` editor, and a transform statement can't drop a whole
span, log or data point. Write the same condition in the filter processor
instead. A record is dropped when any condition in the list is true.

```yaml
processors:
  filter/drop:
    error_mode: ignore
    trace_conditions:
      - span.name == "healthcheck"
      - span.attributes["url.path"] == "/metrics"
    log_conditions:
      - log.severity_number < SEVERITY_NUMBER_INFO
```

To remove a field instead of the whole record, use `delete_key` or
`delete_matching_keys`, below.

### clear

Resets a field to its type's empty value: `""`, `0`, `false`, or an empty
map or slice.

```yaml
statements:
  - clear(attributes["db.statement"])
```

### delete_key

Removes a single key from a map.

```yaml
statements:
  - delete_key(attributes, "credit_card_number")
  - delete_key(resource.attributes, "internal.debug.id")
```

### delete_matching_keys

Removes all keys matching a regex pattern.

```yaml
statements:
  # Remove all internal debugging attributes
  - delete_matching_keys(attributes, "internal\\.debug\\..*")
  # Remove all PII-prefixed fields
  - delete_matching_keys(attributes, "pii\\..*")
```

### keep_matching_keys

Retains only keys matching a pattern, removing everything else.

```yaml
statements:
  # Keep only http.* and service.* attributes
  - keep_matching_keys(attributes, "(http|service)\\..*")
```

### keep_keys

Keeps only the specified keys in a map.

```yaml
statements:
  - keep_keys(attributes, ["http.method", "http.status_code", "http.route"])
```

### replace_pattern

Replaces parts of a string matching a regex.

```yaml
statements:
  # Mask credit card numbers
  - replace_pattern(attributes["http.url"], "(card=)\\d+", "$1****")
  # Normalize user IDs in span names
  - replace_pattern(name, "/users/[0-9]+", "/users/{id}")
```

### replace_match

Replaces the entire string if it matches a glob pattern.

```yaml
statements:
  - replace_match(name, "GET /health*", "healthcheck")
```

### replace_all_patterns

Replaces regex matches across all values in a map.

```yaml
statements:
  # Redact email addresses in all attributes
  - replace_all_patterns(attributes, "value", "[a-zA-Z0-9.]+@[a-zA-Z0-9.]+", "REDACTED")
```

### replace_all_matches

Replaces glob-pattern matches across all values in a map.

```yaml
statements:
  - replace_all_matches(attributes, "password=*", "password=***")
```

### flatten

Flattens a nested map into dot-separated keys at the root level.

```yaml
statements:
  # {"http": {"method": "GET"}} → {"http.method": "GET"}
  - flatten(attributes)
  # With prefix
  - flatten(attributes, "app")
```

### merge_maps

Merges one map into another using a conflict resolution strategy.

```yaml
statements:
  # Strategies: insert (skip existing), update (overwrite existing), upsert (always write)
  - merge_maps(attributes, resource.attributes, "insert")
```

### limit

Reduces a map to a maximum number of keys, keeping priority keys.

```yaml
statements:
  - limit(attributes, 20, ["http.method", "http.status_code", "service.name"])
```

### truncate_all

Limits string length for all values in a map.

```yaml
statements:
  # Truncate all attribute values to 256 bytes
  - truncate_all(attributes, 256)
```

### stringify_all

Converts every non-string value in a map to a string, which helps when a
backend expects string attributes.

```yaml
statements:
  - stringify_all(attributes)
```

### append

Adds values to a field, converting scalars to arrays if needed.

```yaml
statements:
  - append(attributes["tags"], "processed")
```

### delete_index

Removes elements from a slice by index.

```yaml
statements:
  - delete_index(attributes["items"], 0)
```

---

## Converter Functions

OTTL converter functions are pure functions — they return a value and do
not modify data directly. Use them as arguments inside editors or `where`
conditions. Both the transform processor and filter processor support all
converter functions listed below.

### String Parsing and Formatting

| Function | Description | Example |
| -------- | ----------- | ------- |
| `Concat(values[], delimiter)` | Joins values into a string | `Concat([attributes["first"], attributes["last"]], " ")` |
| `Split(value, delimiter)` | Splits a string into a slice | `Split(attributes["tags"], ",")` |
| `Substring(value, start, length)` | Extracts a substring | `Substring(attributes["trace_id"], 0, 8)` |
| `Format(fmt, values[])` | Printf-style formatting | `Format("%s-%d", [attributes["svc"], attributes["ver"]])` |
| `Trim(value, cutset)` | Trims characters from both ends | `Trim(attributes["path"], "/")` |
| `TrimPrefix(value, prefix)` | Removes a prefix | `TrimPrefix(name, "GET ")` |
| `TrimSuffix(value, suffix)` | Removes a suffix | `TrimSuffix(name, ".internal")` |
| `HasPrefix(value, prefix)` | Checks if string starts with prefix | Used in `where` clauses |
| `HasSuffix(value, suffix)` | Checks if string ends with suffix | Used in `where` clauses |

### Case Conversion

| Function | Description |
| -------- | ----------- |
| `ToLowerCase(value)` | Converts to lowercase |
| `ToUpperCase(value)` | Converts to UPPERCASE |
| `ToCamelCase(value)` | Converts to camelCase |
| `ToSnakeCase(value)` | Converts to snake_case |
| `ConvertCase(value, format)` | General case conversion |

### Data Parsing

| Function | Description | Example |
| -------- | ----------- | ------- |
| `ParseJSON(value)` | Parses a JSON string | `ParseJSON(body)["level"]` |
| `ParseCSV(value)` | Parses CSV to a slice | `ParseCSV(body)` |
| `ParseKeyValue(value, delim, assign)` | Parses `key=value` strings | `ParseKeyValue(body, " ", "=")` |
| `ParseXML(value)` | Parses XML to a map | `ParseXML(body)` |
| `ParseSimplifiedXML(value)` | Parses XML with flat structure | `ParseSimplifiedXML(body)` |
| `ParseInt(value, base, bits)` | Parses a string to integer | `ParseInt("FF", 16, 64)` |
| `ParseSeverity(value)` | Converts severity text to number | `ParseSeverity("ERROR")` |
| `ExtractPatterns(value, regex)` | Extracts named regex groups | `ExtractPatterns(body, "status=(?P<status>\\d+)")` |
| `ExtractGrokPatterns(value, pattern)` | Extracts using Grok syntax | `ExtractGrokPatterns(body, "%{COMMONAPACHELOG}")` |
| `UserAgent(value)` | Parses User-Agent headers | `UserAgent(attributes["http.user_agent"])` |
| `URL(value)` | Parses a URL into components | `URL(attributes["http.url"])` |

### Type Conversion and Checking

| Function | Description |
| -------- | ----------- |
| `Int(value)` | Converts to integer |
| `Double(value)` | Converts to float |
| `String(value)` | Converts to string |
| `Bool(value)` | Converts to boolean |
| `IsInt(value)` | Returns true if integer |
| `IsDouble(value)` | Returns true if float |
| `IsString(value)` | Returns true if string |
| `IsBool(value)` | Returns true if boolean |
| `IsMap(value)` | Returns true if map |
| `IsList(value)` | Returns true if list/slice |
| `IsEmpty(value)` | True for nil, an empty map or slice, or a zero value such as `""`, `0` or `false` |
| `Coalesce([values])` | First value in the list that isn't nil |

### Pattern Matching

| Function | Description | Example |
| -------- | ----------- | ------- |
| `IsMatch(value, pattern)` | Regular expression match | `IsMatch(name, "^GET /api/")` |
| `IsRootSpan()` | True if span has no parent | Used in `where` clauses |

### Hashing

| Function | Output |
| -------- | ------ |
| `SHA256(value)` | SHA-256 hex string |
| `SHA512(value)` | SHA-512 hex string |
| `SHA1(value)` | SHA-1 hex string |
| `MD5(value)` | MD5 hex string |
| `FNV(value)` | FNV-1a hash |
| `Murmur3Hash(value)` | Murmur3 32-bit hash |
| `XXH3(value)` | 64-bit xxHash (XXH3) |
| `XXH128(value)` | 128-bit xxHash |
| `Murmur3Hash128(value)` | Murmur3 128-bit hash |

### Time Functions

| Function | Description | Example |
| -------- | ----------- | ------- |
| `Now()` | Current time, as a time value | `set(attributes["processed_at"], UnixMilli(Now()))` |
| `Time(value, format)` | Parses a time string | `Time("2024-01-15", "2006-01-02")` |
| `FormatTime(value, format)` | Formats time to string | `FormatTime(start_time, "2006-01-02")` |
| `TruncateTime(value, duration)` | Rounds time down | `TruncateTime(start_time, Duration("1h"))` |
| `Duration(value)` | Parses duration string | `Duration("5m30s")` |
| `Unix(seconds, nanoseconds)` | Builds a time from Unix seconds (nanoseconds optional) | `Unix(1700000000)` |
| `UnixSeconds(value)` | Time to Unix seconds | `UnixSeconds(Now())` |
| `UnixMilli(value)` | Time to Unix milliseconds | — |
| `UnixMicro(value)` | Time to Unix microseconds | — |
| `UnixNano(value)` | Time to Unix nanoseconds | — |

Time component extractors: `Year`, `Month`, `Day`, `Hour`, `Minute`,
`Second`, `Nanosecond`, `Weekday`.

Duration converters: `Hours`, `Minutes`, `Seconds`, `Milliseconds`,
`Microseconds`, `Nanoseconds`.

### Map and Slice Operations

| Function | Description | Example |
| -------- | ----------- | ------- |
| `Keys(map)` | Returns all keys | `Keys(attributes)` |
| `Values(map)` | Returns all values | `Values(attributes)` |
| `Len(value)` | Length of string, map, or slice | `Len(attributes) > 50` |
| `Index(slice, value)` | Find position in slice | — |
| `Sort(slice, order)` | Returns a sorted copy; `order` is `"asc"` (default) or `"desc"` | `Sort(attributes["tags"])` |
| `SliceToMap(slice)` | Converts key-value pairs to map | — |
| `ContainsValue(slice, value)` | True if the slice contains the value | `ContainsValue(attributes["tags"], "beta")` |
| `ToKeyValueString(map, delim, assign)` | Map to `key=value` string | `ToKeyValueString(attributes, " ", "=")` |

### Identity

| Function | Description |
| -------- | ----------- |
| `TraceID(value)` | Converts hex string to TraceID |
| `SpanID(value)` | Converts hex string to SpanID |
| `UUID()` | Generates a version 4 UUID |
| `UUIDv7()` | Generates a time-ordered version 7 UUID |

### Encoding

| Function | Description |
| -------- | ----------- |
| `Base64Encode(value)` | Encodes to base64 |
| `Hex(value)` | Converts bytes to hex |
| `Decode(value, encoding)` | Decodes text from encoding |

### Network

| Function | Description |
| -------- | ----------- |
| `IsInCIDR(ip, [cidrs])` | True if the IP is in any of the CIDR ranges |
| `CommunityID(...)` | Generates network flow community ID |
| `IsValidLuhn(value)` | Validates Luhn checksum (credit cards) |

### Math

| Function | Description |
| -------- | ----------- |
| `Log(value)` | Natural logarithm of a number (it does not write to the Collector log) |

### XML

`GetXML`, `InsertXML`, `RemoveXML`, `ConvertTextToElementsXML` and
`ConvertAttributesToElementsXML` read and edit XML strings using XPath, for
logs whose body is XML.

### Experimental lambda converters

`All`, `Any`, `Filter`, `Find`, `MapEach`, `MapKeys`, `Reduce` and `When`
take a lambda expression, written as `(key, value) => body`, and apply it to
each element of a map or slice. They were added in contrib v0.157.0. They
are experimental: they only parse when the Collector runs with
`--feature-gates=ottl.functions.enableLambda`, and their names and
arguments may still change. Don't rely on them in production configs yet.

---

## OTTL Function Examples

### Redact PII from Spans

Remove sensitive attributes and mask patterns in URLs:

```yaml
processors:
  transform/redact:
    trace_statements:
      - context: span
        statements:
          - delete_key(attributes, "user.email")
          - delete_key(attributes, "user.phone")
          - delete_matching_keys(attributes, "credit_card.*")
          - replace_pattern(attributes["http.url"], "(token=)[^&]*", "$1***")
          - set(attributes["http.request.header.authorization"], "REDACTED")
            where attributes["http.request.header.authorization"] != nil
```

### Normalize Span Names

Replace dynamic path segments with placeholders for better grouping. See
[Transforming Spans Using OTTL](ottl-span-transformations.md) for more span
examples.

```yaml
processors:
  transform/normalize:
    trace_statements:
      - context: span
        statements:
          - replace_pattern(name, "/users/[0-9a-f-]+", "/users/{id}")
          - replace_pattern(name, "/orders/[0-9]+", "/orders/{id}")
          - set(name, Concat([attributes["http.method"], " ", attributes["http.route"]], ""))
            where attributes["http.route"] != nil
```

### Parse JSON Log Bodies

Extract structured fields from JSON-formatted log bodies. For a deeper
walkthrough of `ExtractPatterns`, see
[Extract Fields from Log Body](extract-fields-from-log-body.md).

```yaml
processors:
  transform/parse_json:
    log_statements:
      - context: log
        statements:
          - set(severity_text, ParseJSON(body)["level"])
            where IsString(body)
          - set(attributes["request.method"], ParseJSON(body)["method"])
            where IsString(body)
          - set(attributes["request.path"], ParseJSON(body)["path"])
            where IsString(body)
          - set(attributes["request.duration_ms"], ParseJSON(body)["duration"])
            where IsString(body)
```

### Drop Noisy Telemetry

Filter out health checks, internal traffic, and low-value spans. For
regex-based log filtering, see
[Filter Logs with Regex and JSON](filter-logs-regex-and-json.md).

Dropping is the filter processor's job; OTTL has no `delete()`:

```yaml
processors:
  filter/drop_noise:
    error_mode: ignore
    trace_conditions:
      - span.name == "healthcheck"
      - span.attributes["url.path"] == "/ready"
      - span.attributes["url.path"] == "/metrics"
      - IsMatch(span.name, "^internal")
    log_conditions:
      - IsMatch(log.body, "healthcheck")
      - log.severity_number < SEVERITY_NUMBER_INFO
```

### Enrich Metrics with Resource Attributes

Copy resource-level metadata into datapoint attributes for querying:

```yaml
processors:
  transform/enrich_metrics:
    metric_statements:
      - context: datapoint
        statements:
          - set(attributes["service.name"], resource.attributes["service.name"])
          - set(attributes["k8s.namespace"], resource.attributes["k8s.namespace.name"])
          - set(attributes["deployment"], resource.attributes["k8s.deployment.name"])
```

### Hash Identifiers for Privacy

Replace user-identifiable values with hashes:

```yaml
processors:
  transform/hash_pii:
    trace_statements:
      - context: span
        statements:
          - set(attributes["user.id"], SHA256(attributes["user.id"]))
            where attributes["user.id"] != nil
          - set(attributes["session.id"], SHA256(attributes["session.id"]))
            where attributes["session.id"] != nil
```

### Extract Log Fields with Regex

Pull structured data from unstructured log lines:

```yaml
processors:
  transform/extract:
    log_statements:
      - context: log
        statements:
          - set(attributes["status"], ExtractPatterns(body, "status=(?P<status>\\d+)")["status"])
          - set(attributes["method"], ExtractPatterns(body, "method=(?P<method>[A-Z]+)")["method"])
          - set(attributes["duration"], ExtractPatterns(body, "duration=(?P<duration>[0-9.]+)")["duration"])
```

---

## OTTL Where Clauses and Conditions

Every OTTL statement supports an optional `where` clause. The condition
must evaluate to a boolean.

```yaml
statements:
  # String comparison
  - set(name, "auth-check") where attributes["http.route"] == "/auth"

  # Numeric comparison
  - set(attributes["slow"], true) where end_time_unix_nano - start_time_unix_nano > 1000000000

  # Nil check
  - set(attributes["http.method"], "UNKNOWN") where attributes["http.method"] == nil

  # Pattern match (regular expression)
  - set(attributes["internal"], true) where IsMatch(name, "^internal")

  # Type check
  - set(attributes["retry"], Int(attributes["retry"])) where IsString(attributes["retry"])

  # Combined conditions (AND)
  - set(attributes["probe"], true) where attributes["url.path"] == "/health" and kind.string == "Server"

  # Combined conditions (OR)
  - set(attributes["tier"], "critical")
    where attributes["service.name"] == "payments" or attributes["service.name"] == "auth"
```

## OTTL Error Handling

Set `error_mode` to control what happens when a statement fails:

| Mode | Behavior |
| ---- | -------- |
| `ignore` | Log the error, skip the statement, continue (the default, and the mode upstream recommends) |
| `silent` | Like `ignore`, without logging the error |
| `propagate` | Return the error up the pipeline, which drops the whole batch |

```yaml
processors:
  transform/safe:
    error_mode: ignore
    log_statements:
      - context: log
        statements:
          # Won't crash if body isn't valid JSON
          - set(attributes["level"], ParseJSON(body)["level"])
```

Leave it on `ignore` for mixed-format data where some records won't match
your statements. Use `propagate` only when a failed statement should stop
the data from being exported at all.

## OTTL Playground

The [OTTL Playground](https://ottl.run/) lets you test OTTL functions
interactively before deploying to production. Paste sample telemetry data
(spans, logs, or metrics in JSON format), write your OTTL statements, and
see the transformed output immediately. The playground supports all editor
and converter functions listed on this page. Use it to validate regex
patterns in `replace_pattern`, test `ParseJSON` against real log bodies,
or experiment with `where` clause conditions before editing your Collector
config.

### Example: try this in the playground

Paste a log record whose body is JSON, such as
`{"level":"error","user_id":"u-42","msg":"payment declined"}`, choose the
transform processor and log statements, and run:

```yaml
log_statements:
  - merge_maps(log.attributes, ParseJSON(log.body), "upsert") where IsMatch(log.body, "^\\{")
  - set(log.severity_text, log.attributes["level"]) where log.attributes["level"] != nil
```

The record comes out with the JSON fields as attributes and the level copied
into the severity text. This is the output from Collector 0.166.0 for the
same statements:

```text
SeverityText: error
Body: Str({"level":"error","user_id":"u-42","msg":"payment declined"})
Attributes:
     -> user_id: Str(u-42)
     -> msg: Str(payment declined)
     -> level: Str(error)
```

The body is left as it was. Add `set(log.body, log.attributes["msg"])` if you
want only the message kept there. `SeverityNumber` doesn't change; set it
separately if your backend filters on it.

## OTTL Best Practices

- **Test OTTL functions locally first.** Paste them into the playground,
  then run the Collector with the `debug` exporter on sample data. Keep
  `error_mode: ignore` in production; `propagate` drops the whole batch
  when one statement fails.
- **Order matters.** Statements execute sequentially. A `delete_key` before
  a `set` referencing that key will cause the `set` to fail.
- **Watch cardinality.** Functions like `flatten` can explode attribute
  counts. Use `limit` or `keep_keys` to control map sizes.
- **Use specific contexts.** A `resource` statement runs once per batch; a
  `span` statement runs once per span. Put shared logic at the highest
  context level for better performance.
- **Monitor Collector resources.** Complex OTTL pipelines (regex, JSON
  parsing) add CPU and memory overhead. Profile with `pprof` under
  production load.

## FAQ

### What is OTTL in OpenTelemetry?

OTTL, the OpenTelemetry Transformation Language, is a domain-specific
language for transforming telemetry inside the Collector. It runs in the
transform processor and modifies spans, metrics, and logs through editor
functions such as `set`, `delete_key`, and `replace_pattern`, and
converter functions such as `ParseJSON`, `Concat`, `Int`, and `IsMatch`.

### Is OTTL stable?

Yes, for traces, metrics and logs, since opentelemetry-collector-contrib
v0.164.0. The standard functions are frozen for OTTL 1.x. Profiles support,
the lambda converters and other experimental functions are not covered.
The transform processor itself is still beta, and the filter processor alpha.

### Is there a delete function in OTTL?

No. To drop whole spans, logs or data points, use conditions in the filter
processor, such as `span.name == "healthcheck"`. To remove a single
attribute, use the `delete_key` or `delete_matching_keys` editors.

### What is the difference between OTTL editors and converters?

Editors modify telemetry in place, changing, deleting, or rearranging
fields (`set`, `delete_key`, `flatten`). Converters are pure functions
that return a value with no side effects (`ParseJSON`, `SHA256`,
`IsMatch`). Editors stand alone as statements; converters appear as
arguments inside other functions.

### How do I test OTTL expressions before deploying?

Use the OTTL Playground at `ottl.run` for interactive testing: paste
sample telemetry, write the statements, and see the transformed output.
Before production, run the Collector locally with debug logging and a
small sample of real traffic.

### What contexts does OTTL support?

Signal-specific ones: `resource`, `scope`, `span`, and `spanevent` for
traces; `resource`, `scope`, `metric`, and `datapoint` for metrics; and
`resource`, `scope`, and `log` for logs. The context determines which
paths are reachable, so span context exposes `span.name` and
`span.attributes` while log context exposes `body` and `severity_text`.

### How do I check conditions across multiple spans in OTTL?

You cannot. OTTL contexts are hierarchical, so a span statement can read
resource and scope fields but never another span in the same trace. Use
`where` clauses to filter individual spans, and the tail sampling
processor for decisions that depend on the whole trace.

### How do I use ParseJSON in OTTL?

Call `ParseJSON(body)` to turn a JSON string into a map, then index it:
`set(attributes["level"], ParseJSON(body)["level"])`. Guard it with a
`where IsString(body)` clause, since `ParseJSON` fails on non-string
input, and set `error_mode` to `ignore` when log bodies are mixed format.

### How do I delete attributes in OTTL?

Use `delete_key(attributes, "key_name")` for one attribute,
`delete_matching_keys(attributes, "pattern.*")` for everything matching a
regex, or `keep_keys(attributes, ["key1", "key2"])` to drop everything
except the keys you list.

### What is error_mode in the OTTL transform processor?

`error_mode` decides what happens when a statement fails. `ignore`, the
default, logs the error and moves on to the next statement. `silent` does
the same without logging. `propagate` returns the error, and the whole batch
is dropped. Upstream recommends `ignore`.

## Related Guides

- [Transform Logs](transform-logs.md) — Extract trace and span IDs from logs
- [OTel Collector Configuration](../../instrument/collector-setup/otel-collector-config.md)
  — Collector setup basics
- [Debugging OTel Pipelines](../debugging-otel-pipelines.md) — Diagnose
  data loss and processor issues
- [Recommended Collector Configuration](../recommended-collector-configuration.md)
  — Production settings for batching, retries, and memory
