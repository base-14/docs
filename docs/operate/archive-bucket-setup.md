---
title: Set Up a Bucket for Long-Term Archives
sidebar_label: Archive Bucket Setup
sidebar_position: 8
description: >-
  Set up an Amazon S3, Google Cloud Storage or Azure Blob Storage bucket for
  base14 to archive your telemetry into, and the credentials base14 needs.
keywords:
  - long-term archive
  - telemetry archive
  - bring your own bucket
  - s3 archive bucket
  - gcs hmac key
  - azure blob storage archive
  - data retention
---

# Set Up a Bucket for Long-Term Archives

base14 can archive your telemetry to a storage bucket in **your own** cloud
account before it ages out of Scout. Each day of each table is written once,
checked against the source, and kept in your bucket for as long as you choose.
When you need old data again, base14 restores the days you ask for from the
same bucket.

You create the bucket, give base14 a credential limited to it, and send that
credential over the secure channel base14 Support gives you. base14 checks the
bucket regularly: that the archives are still there and readable, that the
credential still works, and that no lifecycle rule will move or delete them.

This page covers the three supported providers:

- [Amazon S3](#amazon-s3)
- [Google Cloud Storage](#google-cloud-storage)
- [Azure Blob Storage](#azure-blob-storage)

:::info What every bucket needs

- **Readable storage.** Archives must stay in a storage class or access tier
  that can be read at once. Classes that need a restore before a read (S3
  Glacier, GCS Archive, Azure Archive) make those days unreadable, and base14
  reports them as damaged.
- **No lifecycle rule under the archive path.** A rule that moves or deletes
  objects where base14 writes is reported as a policy violation.
- **No retention lock.** base14 checks access by writing, reading and deleting
  a small test object, so a retention policy or object lock that blocks deletes
  makes that check fail.
- **Leave the archive objects alone.** Don't move, rename or delete anything
  under the archive path. base14 reports a missing or changed archive, but
  can't recreate a day that has already aged out of Scout.
- **Storage and request costs are yours.** They are billed to your account.
  Restores read from the bucket, so a colder class or tier costs more to
  restore from.

:::

base14 writes only under one path inside the bucket, called the archive path
on this page. base14 Support tells you what it is when you set up the bucket.

## Amazon S3

### Create the Bucket

Create a bucket in the region of your choice.

- **Storage class:** S3 Standard. Don't use Intelligent-Tiering, Glacier or a
  lifecycle transition for objects under the archive path.
- **Object Lock:** leave it off, or set no default retention.
- **Encryption:** the default SSE-S3 needs nothing extra. If the bucket uses
  SSE-KMS with your own key, also allow the IAM user below to use that key
  (`kms:Encrypt`, `kms:Decrypt` and `kms:GenerateDataKey`).
- **Bucket policy:** don't limit access to VPC endpoints or IP ranges that
  exclude base14. Ask base14 Support for its egress addresses if you need to
  allow them.

### Create an IAM User and Access Key

base14 needs a static access key: an IAM user's key pair, not temporary
session credentials. Replace `BUCKET` with your bucket and `ARCHIVE_PATH`
with the archive path from base14 Support:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ArchiveObjects",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:AbortMultipartUpload"
      ],
      "Resource": "arn:aws:s3:::BUCKET/ARCHIVE_PATH/*"
    },
    {
      "Sid": "ArchiveBucket",
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:GetLifecycleConfiguration"],
      "Resource": "arn:aws:s3:::BUCKET"
    }
  ]
}
```

With the AWS CLI:

```bash
aws iam create-user --user-name base14-archive
aws iam put-user-policy --user-name base14-archive \
  --policy-name base14-archive --policy-document file://policy.json
aws iam create-access-key --user-name base14-archive
```

### Send to base14

- The bucket name and its region.
- The access key ID and secret access key.

## Google Cloud Storage

### Create the Bucket

- **Storage class:** Standard. Keep **Autoclass** off: it moves objects to
  Nearline, Coldline or Archive.
- **Lifecycle:** no rule that changes the storage class of, or deletes,
  objects under the archive path.
- **Retention policy:** none, and no bucket lock. Soft delete can stay on.
- **Access control:** uniform or fine-grained both work.

### Create a Service Account and HMAC Key

base14 writes to Cloud Storage through its S3-compatible API, which takes an
HMAC key belonging to a service account. Give the service account two roles
**on the bucket only**:

- **Storage Object Admin** (`roles/storage.objectAdmin`): write, read, list and
  delete the archive objects.
- **Storage Legacy Bucket Reader** (`roles/storage.legacyBucketReader`): read
  the bucket's lifecycle configuration.

With the gcloud CLI, replacing `PROJECT` and `BUCKET`:

```bash
gcloud iam service-accounts create base14-archive --project=PROJECT
SA=base14-archive@PROJECT.iam.gserviceaccount.com
gcloud storage buckets add-iam-policy-binding gs://BUCKET \
  --member="serviceAccount:$SA" --role=roles/storage.objectAdmin
gcloud storage buckets add-iam-policy-binding gs://BUCKET \
  --member="serviceAccount:$SA" --role=roles/storage.legacyBucketReader
gcloud storage hmac create "$SA" --project=PROJECT
```

The last command prints the HMAC access ID and secret. The secret is shown
only once.

### Send to base14

- The bucket name.
- The HMAC access ID and secret.

## Azure Blob Storage

Azure needs two credentials: a **storage account key**, which base14 uses to
write and read the archives, and a **service principal** with read-only access
to the storage account's settings, which base14 uses to check its lifecycle
management policy. The account key can't read that policy, so both are
required.

### Create a Storage Account

Create a **dedicated** storage account that holds only the base14 archive. The
account key grants access to the whole account, so don't share the account
with other data.

- **Kind:** StorageV2 (general-purpose v2), Standard performance. Redundancy
  and region are your choice.
- **Hierarchical namespace:** off.
- **Allow storage account key access:** on. If an Azure Policy in your
  organization turns it off, base14's key is refused.
- **Network access:** the public endpoint must be reachable by base14. Private
  endpoints alone don't work; ask base14 Support for its egress addresses if
  you restrict access by IP.
- **Default access tier:** Hot, Cool or Cold. Not Archive.
- **Immutability:** no time-based retention policy or legal hold on the
  container.

### Create the Container

Create a private container (3–63 lowercase letters, digits and hyphens).
base14 never creates one: if the container is missing, archiving stops until it
is back.

With the Azure CLI, replacing `RG`, `ACCOUNT`, `REGION` and `CONTAINER`:

```bash
az storage account create --resource-group RG --name ACCOUNT \
  --location REGION --kind StorageV2 --sku Standard_LRS \
  --access-tier Hot --allow-shared-key-access true \
  --min-tls-version TLS1_2 --hns false
az storage container create --account-name ACCOUNT --name CONTAINER \
  --auth-mode login
az storage account keys list --resource-group RG --account-name ACCOUNT \
  --query "[0].value" --output tsv
```

The last command prints `key1`. Send one key only: you rotate by sending
base14 the other key, waiting for base14 to confirm, and then regenerating the
old one.

### Create the Service Principal

Create an app registration with a client secret in your Entra ID tenant, and
assign it the built-in **Reader** role scoped to the storage account only.
Reader can see the account's settings but not its data.

```bash
ACCOUNT_ID=$(az storage account show --resource-group RG --name ACCOUNT \
  --query id --output tsv)
az ad sp create-for-rbac --name base14-archive-reader \
  --role Reader --scopes "$ACCOUNT_ID"
az account show --query id --output tsv
```

`create-for-rbac` prints the `appId` (client ID), `password` (client secret)
and `tenant` (tenant ID). The last command prints the subscription ID.

The client secret expires (one year by default). Send base14 a new one before
it does: until then, base14 can't check the lifecycle policy.

### Lifecycle Management

No lifecycle management rule may move blobs under the archive path to the
Archive tier or delete them. Rules that move them to Cool or Cold are reported
too: those blobs stay readable, but restoring from them costs more.

### Send to base14

- The storage account name and the container name.
- One storage account key.
- The service principal's tenant ID, client ID and client secret.
- The subscription ID and resource group of the storage account.

## FAQ

### Can base14 use the bucket for anything other than archives?

No. The credential you create is limited to the bucket (or, on Azure, the
storage account), and base14 only writes, reads and deletes objects under the
archive path, plus its access-check test object.

### What happens if the credential stops working?

Archiving pauses for your tenant and base14 is alerted. Days still in Scout are
archived once access is back; days that age out of Scout in the meantime can't
be archived. Rotate credentials by sending base14 the new one first.

### Can I change the bucket later?

Not for days already archived: each archived day is recorded with its
location. Contact base14 Support before moving to a new bucket.
