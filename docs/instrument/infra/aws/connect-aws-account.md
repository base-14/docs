---
date: 2026-12-10
id: connect-aws-account
title: Connect an AWS Account to base14 Scout with a Cross-Account IAM Role
sidebar_label: Connect an AWS Account
sidebar_position: 0
description:
  Give base14 Scout read-only access to your AWS account with a cross-account
  IAM role and an external ID. No access keys to share or rotate. Trust
  policy, per-feature permissions, and CloudFormation, Terraform and CLI
  snippets.
keywords:
  [
    scout aws integration,
    aws cross-account role,
    aws external id,
    scout iam role,
    cloudwatch cross-account access,
    aws cost and usage report access,
    base14 scout aws,
  ]
---

## Overview

Some Scout features read data straight from your AWS account, for example the
[CloudWatch datasource](./cloudwatch-metrics/cloudwatch-datasource.md). Scout
gets that access through an **IAM role you create in your account**. base14
assumes the role with an **external ID** that is unique to your tenant.

You share no access keys, and nothing needs rotating. You decide what the role
can read, and you can revoke access at any time by deleting the role or
editing its trust policy.

Create the role once and reuse it for every Scout feature that reads from AWS.
To turn on another feature later, add that feature's permissions to the same
role.

:::tip TL;DR

1. Ask base14 for your **external ID**.
2. Create an IAM role that trusts base14's Scout principal and requires that
   external ID.
3. Attach the permissions for the features you want (see
   [Permissions by feature](#permissions-by-feature)).
4. Send the role ARN to base14.

:::

## How it works

```text
base14 Scout                         Your AWS account
role/scout-cw-integration ──sts:AssumeRole + external ID──▶ your role
(010526246885)                                               │
                                                             └─ read-only APIs
                                                                (CloudWatch,
                                                                 Logs, S3, ...)
```

Scout assumes your role with temporary credentials (STS) only when it needs to
read data, for example when a dashboard panel loads. The external ID prevents
any other base14 customer from pointing Scout at your role.

## Step 1: Get your external ID from base14

[Contact the base14 team](mailto:support@base14.io) and ask for the AWS
integration external ID for your tenant. It looks like
`base14-<tenant>-<random>`. Treat it like a username: it is not a secret, but
use it only for this role.

## Step 2: Create the role

Name the role anything you like. The examples use `scout-cw-integration`.
Replace `<EXTERNAL_ID>` with the value from Step 1.

### Trust policy

```json showLineNumbers title="scout-trust-policy.json"
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowBase14Scout",
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::010526246885:role/scout-cw-integration"
      },
      "Action": "sts:AssumeRole",
      "Condition": {
        "StringEquals": { "sts:ExternalId": "<EXTERNAL_ID>" }
      }
    }
  ]
}
```

### AWS CLI

```bash showLineNumbers
aws iam create-role \
  --role-name scout-cw-integration \
  --assume-role-policy-document file://scout-trust-policy.json \
  --description "base14 Scout read-only access"

aws iam put-role-policy \
  --role-name scout-cw-integration \
  --policy-name scout-read \
  --policy-document file://scout-permissions.json
```

`scout-permissions.json` holds the statements for the features you want, from
[Permissions by feature](#permissions-by-feature).

### Terraform

```hcl showLineNumbers title="scout.tf"
variable "scout_external_id" {
  type = string
}

data "aws_iam_policy_document" "scout_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::010526246885:role/scout-cw-integration"]
    }
    condition {
      test     = "StringEquals"
      variable = "sts:ExternalId"
      values   = [var.scout_external_id]
    }
  }
}

resource "aws_iam_role" "scout" {
  name               = "scout-cw-integration"
  assume_role_policy = data.aws_iam_policy_document.scout_trust.json
}

resource "aws_iam_role_policy" "scout_read" {
  name   = "scout-read"
  role   = aws_iam_role.scout.id
  policy = file("${path.module}/scout-permissions.json")
}

output "scout_role_arn" {
  value = aws_iam_role.scout.arn
}
```

### CloudFormation

```yaml showLineNumbers title="scout-role.yaml"
Parameters:
  ExternalId:
    Type: String
Resources:
  ScoutRole:
    Type: AWS::IAM::Role
    Properties:
      RoleName: scout-cw-integration
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              AWS: arn:aws:iam::010526246885:role/scout-cw-integration
            Action: sts:AssumeRole
            Condition:
              StringEquals:
                sts:ExternalId: !Ref ExternalId
      ManagedPolicyArns:
        - arn:aws:iam::aws:policy/CloudWatchReadOnlyAccess
Outputs:
  RoleArn:
    Value: !GetAtt ScoutRole.Arn
```

The CloudFormation example attaches the AWS managed `CloudWatchReadOnlyAccess`
policy, which covers both CloudWatch metrics and CloudWatch Logs. Swap it for
the narrower statements below if you prefer least privilege.

## Permissions by feature

Every permission is read-only. Combine the statements for the features you use
into one policy on the role.

### CloudWatch metrics

Used by the [CloudWatch datasource](./cloudwatch-metrics/cloudwatch-datasource.md)
for metric panels.

```json showLineNumbers
{
  "Sid": "ScoutCloudWatchMetrics",
  "Effect": "Allow",
  "Action": [
    "cloudwatch:DescribeAlarmsForMetric",
    "cloudwatch:DescribeAlarmHistory",
    "cloudwatch:DescribeAlarms",
    "cloudwatch:ListMetrics",
    "cloudwatch:GetMetricData",
    "cloudwatch:GetInsightRuleReport",
    "ec2:DescribeRegions",
    "tag:GetResources"
  ],
  "Resource": "*"
}
```

### CloudWatch Logs

Used by the CloudWatch datasource for Logs Insights queries. Without these,
metric panels still work but log queries return `AccessDenied`.

```json showLineNumbers
{
  "Sid": "ScoutCloudWatchLogs",
  "Effect": "Allow",
  "Action": [
    "logs:DescribeLogGroups",
    "logs:GetLogGroupFields",
    "logs:StartQuery",
    "logs:StopQuery",
    "logs:GetQueryResults",
    "logs:GetLogEvents"
  ],
  "Resource": "*"
}
```

To limit Scout to some log groups, replace `"Resource": "*"` with their ARNs,
for example `arn:aws:logs:ap-south-1:<ACCOUNT_ID>:log-group:/app/*`.
`logs:DescribeLogGroups` must stay on `*`.

### Cost and Usage Report

Used by Scout features that read your AWS Cost and Usage Report (CUR 2.0 /
Data Exports). Scope it to the bucket and prefix your export writes to.

```json showLineNumbers
{
  "Sid": "ScoutCostAndUsageReport",
  "Effect": "Allow",
  "Action": ["s3:GetObject", "s3:ListBucket"],
  "Resource": [
    "arn:aws:s3:::<CUR_BUCKET>",
    "arn:aws:s3:::<CUR_BUCKET>/<CUR_PREFIX>/*"
  ]
}
```

If the bucket uses SSE-KMS with a customer managed key, also allow
`kms:Decrypt` on that key.

## Step 3: Send the role ARN to base14

Send base14 the role ARN, for example
`arn:aws:iam::123456789012:role/scout-cw-integration`, and the regions you
want to query. base14 confirms when the integration is live.

## Verify the setup

Check the trust policy before you send the ARN:

```bash
aws iam get-role --role-name scout-cw-integration \
  --query 'Role.AssumeRolePolicyDocument'
```

The output should show principal
`arn:aws:iam::010526246885:role/scout-cw-integration` and your external ID
under `sts:ExternalId`.

Once base14 has connected the role, the feature's own check applies, for
example **Save & test** on the CloudWatch datasource.

## Troubleshooting

### Scout reports "not authorized to perform sts:AssumeRole"

**Cause**: the trust policy does not match.

**Fix**: confirm the principal is exactly
`arn:aws:iam::010526246885:role/scout-cw-integration` and the
`sts:ExternalId` value matches the one base14 gave you, with no extra spaces.

### Metrics work but log queries fail with AccessDenied

**Cause**: the role has the CloudWatch metrics permissions but not the
CloudWatch Logs ones.

**Fix**: add the [CloudWatch Logs](#cloudwatch-logs) statement to the role.

## FAQ

### How do I revoke base14's access to my AWS account?

Delete the role, or remove the `AllowBase14Scout` statement from its trust
policy. Scout can no longer assume the role, and credentials it already holds
expire within an hour.

### Do I need to share AWS access keys with base14?

No. You create an IAM role and base14 assumes it with temporary STS
credentials. No long-lived keys leave your account.

### Why does base14 require an external ID?

The external ID stops another base14 customer from getting Scout to read your
account by guessing your role ARN. AWS recommends it for every third-party
cross-account role.

### Can I use one role for several Scout features?

Yes. Create the role once and attach the permissions for each feature you
enable, such as CloudWatch metrics, CloudWatch Logs, and the Cost and Usage
Report.

### Can Scout change anything in my AWS account?

No. Every permission on this page is read-only, and the role can do only what
its policies allow.

## Related Guides

- [CloudWatch Datasource](./cloudwatch-metrics/cloudwatch-datasource.md) -
  query CloudWatch metrics and logs from Scout UI.
- [AWS Radar](./aws-radar.md) - resource inventory and cost metrics, run in
  your own cluster.
- [AWS IAM: external ID](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_common-scenarios_third-party.html)
  - AWS's guidance on third-party access.
