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

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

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

Each provider's setup comes in two tabs: its web console and its command-line
tool. Pick the one you prefer; your choice applies to the whole page.

:::info What every bucket needs

- **A readable storage class.** On Amazon S3 and Google Cloud Storage, archives
  must stay in the **Standard** storage class. On Azure, they must stay in the
  **Hot**, **Cool** or **Cold** access tier. base14 reports objects in any other
  class or tier (for example S3 Standard-IA, Intelligent-Tiering or Glacier;
  Cloud Storage Nearline, Coldline or Archive; the Azure Archive tier), and
  counts those days as damaged.
- **No lifecycle rule under the archive path.** A rule that moves or deletes
  objects where base14 writes is reported as a policy violation.
- **No retention lock.** base14 checks access by writing, reading and deleting
  a small test object, so a retention policy or object lock that blocks deletes
  makes that check fail.
- **Leave the archive objects alone.** Don't move, rename or delete anything
  under the archive path. base14 reports a missing or changed archive, but
  can't recreate a day that has already aged out of Scout.
- **Storage and request costs are yours.** They are billed to your account.
  Restores read from the bucket, so a colder tier costs more to restore from.

:::

base14 writes only under one path inside the bucket, called the archive path
on this page. base14 Support tells you what it is when you set up the bucket.

## Amazon S3

### What Matters

- **Storage class:** S3 Standard. Don't add a lifecycle transition or use
  Intelligent-Tiering for objects under the archive path.
- **Object Lock:** off.
- **Encryption:** the default SSE-S3 needs nothing extra. If you choose SSE-KMS
  with your own key, also let the IAM user use that key (`kms:Encrypt`,
  `kms:Decrypt` and `kms:GenerateDataKey`).
- **Bucket policy:** don't limit access to VPC endpoints or IP ranges that
  exclude base14. Ask base14 Support for its egress addresses if you need to
  allow them.
- **Credential:** a static access key, an IAM user's key pair, not temporary
  session credentials.

The IAM user gets this policy, which limits it to the archive path. Replace
`BUCKET` with your bucket and `ARCHIVE_PATH` with the archive path from base14
Support:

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

### Setup

<Tabs groupId="setup-method" queryString>
<TabItem value="console" label="Console" default>

#### Step 1: Create the bucket

1. Open the [Amazon S3 console](https://console.aws.amazon.com/s3/).
2. In the navigation bar, choose the **Region** you want the bucket in. It
   can't be changed later.
3. In the left navigation pane, choose **General purpose buckets**, then
   choose **Create bucket**.
4. Under **General configuration**, enter a **Bucket name**. It can't be
   changed later. Leave **Copy settings from existing bucket** empty.
5. Under **Object Ownership**, keep **ACLs disabled (recommended)** with
   **Bucket owner enforced**.
6. Under **Block Public Access settings for this bucket**, keep
   **Block all public access** selected.
7. Under **Bucket Versioning**, keep **Disable**.
8. Under **Tags**, add tags if your organization uses them.
9. Under **Default encryption**, keep **Server-side encryption with Amazon S3
   managed keys (SSE-S3)**, or choose SSE-KMS and your key.
10. Expand **Advanced settings** and keep **Object Lock** set to **Disable**.
11. Choose **Create bucket**.

#### Step 2: Create the policy

1. Open the [IAM console](https://console.aws.amazon.com/iam/).
2. In the left navigation pane, choose **Policies**, then **Create policy**.
3. In the **Policy editor**, choose **JSON**, replace the contents with the
   policy above, and choose **Next**.
4. On the **Review and create** page, enter a **Policy name**, for example
   `base14-archive`, and choose **Create policy**.

#### Step 3: Create the IAM user

1. In the left navigation pane, choose **Users**, then **Create user**.
2. On **Specify user details**, enter a **User name**, for example
   `base14-archive`. Don't give the user console access. Choose **Next**.
3. On **Set permissions**, choose **Attach policies directly**, search for
   `base14-archive`, select it, and choose **Next**.
4. Review the details and choose **Create user**.

#### Step 4: Create an access key

1. In the IAM console, choose **Users**, then the `base14-archive` user.
2. Open the **Security credentials** tab.
3. Under **Access keys**, choose **Create access key**.
4. On **Access key best practices & alternatives**, choose the use case that
   fits (base14 is a third-party service; **Other** works too), confirm the
   recommendation if the console asks, and choose **Next**.
5. Optionally enter a description tag, for example `base14 archive`, and choose
   **Create access key**.
6. On **Retrieve access keys**, copy the **Access key** and choose **Show** to
   copy the **Secret access key**, or choose **Download .csv file**. This is the
   only time the secret is shown.
7. Choose **Done**.

</TabItem>
<TabItem value="cli" label="CLI">

Save the policy above as `policy.json`, and replace `BUCKET` and `REGION`:

```bash
# 1. Create the bucket and block public access
aws s3api create-bucket --bucket BUCKET --region REGION \
  --create-bucket-configuration LocationConstraint=REGION
aws s3api put-public-access-block --bucket BUCKET \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# 2. Create the IAM user with the archive policy
aws iam create-user --user-name base14-archive
aws iam put-user-policy --user-name base14-archive \
  --policy-name base14-archive --policy-document file://policy.json

# 3. Create the access key
aws iam create-access-key --user-name base14-archive
```

- In `us-east-1`, leave out `--create-bucket-configuration`.
- New buckets use SSE-S3 and have Object Lock off by default.
- The last command prints the `AccessKeyId` and `SecretAccessKey`. The secret
  can't be retrieved again.

</TabItem>
</Tabs>

### Send to base14

- The bucket name and its region.
- The access key ID and secret access key.

## Google Cloud Storage

### What Matters

- **Storage class:** Standard. Keep **Autoclass** off: it moves objects to
  Nearline, Coldline or Archive.
- **Lifecycle:** no rule that changes the storage class of, or deletes,
  objects under the archive path.
- **Retention:** no retention policy and no bucket lock. Soft delete can stay
  on.
- **Credential:** an HMAC key belonging to a service account. base14 writes to
  Cloud Storage through its S3-compatible API, which takes HMAC keys.
- **Roles, on the bucket only:**
  - **Storage Object Admin** (`roles/storage.objectAdmin`): write, read, list
    and delete the archive objects;
  - **Storage Legacy Bucket Reader** (`roles/storage.legacyBucketReader`): read
    the bucket's lifecycle configuration.

### Setup

<Tabs groupId="setup-method" queryString>
<TabItem value="console" label="Console" default>

#### Step 1: Create the bucket

1. In the Google Cloud console, go to
   [**Cloud Storage** → **Buckets**](https://console.cloud.google.com/storage/browser)
   and select your project.
2. Choose **Create**.
3. Under **Get started**, enter a bucket name, and add labels if your
   organization uses them. Choose **Continue**.
4. Under **Choose where to store your data**, pick a **Location type**
   (**Region**, **Dual-region** or **Multi-region**) and the location. Choose
   **Continue**.
5. Under **Choose how to store your data**, select **Set a default class** and
   choose **Standard**. Don't select **Autoclass**. Choose **Continue**.
6. Under **Choose how to control access to objects**, keep **Enforce public
   access prevention on this bucket** selected. Under **Access control**,
   either **Uniform** or **Fine-grained** works. Choose **Continue**.
7. Under **Choose how to protect object data**:
   - keep the default **Soft delete policy**;
   - leave **Object versioning** off;
   - under retention, select neither a **bucket retention policy** nor
     **object retention**;
   - keep **Google-managed encryption key**, or choose your own key.
8. Choose **Create**. If the console asks you to confirm that public access
   will be prevented, choose **Confirm**.

#### Step 2: Create the service account

1. Go to
   [**IAM & Admin** → **Service accounts**](https://console.cloud.google.com/iam-admin/serviceaccounts)
   and select the bucket's project.
2. Choose **Create service account**.
3. Enter a **Service account name**, for example `base14-archive`. The
   **Service account ID** fills in. Choose **Create and continue**.
4. Skip the optional **Permissions** and **Principals with access** steps:
   choose **Continue**, then **Done**.
5. Copy the service account's email address from the list, for example
   `base14-archive@PROJECT.iam.gserviceaccount.com`.

#### Step 3: Grant the roles on the bucket

1. Go to **Cloud Storage** → **Buckets** and choose your bucket's name.
2. Open the **Permissions** tab and choose **Grant access**.
3. Under **New principals**, paste the service account's email address.
4. Under **Assign roles**, choose **Select a role** → **Cloud Storage** →
   **Storage Object Admin**.
5. Choose **Add another role**, then **Select a role** → **Cloud Storage
   Legacy** → **Storage Legacy Bucket Reader**.
6. Choose **Save**.

#### Step 4: Create the HMAC key

1. Go to
   [**Cloud Storage** → **Settings**](https://console.cloud.google.com/storage/settings)
   and select the bucket's project.
2. Open the **Interoperability** tab.
3. Under **Access keys for service accounts**, choose **Create a key for a
   service account**.
4. Select the `base14-archive` service account and choose **Create key**.
5. Copy the **Access key** and the **Secret**. The secret is shown only once.
6. Choose **Close**.

</TabItem>
<TabItem value="cli" label="CLI">

Replace `PROJECT`, `BUCKET` and `LOCATION` (for example `us-central1`):

```bash
# 1. Create the bucket
gcloud storage buckets create gs://BUCKET --project=PROJECT \
  --location=LOCATION --default-storage-class=STANDARD \
  --uniform-bucket-level-access --public-access-prevention

# 2. Create the service account
gcloud iam service-accounts create base14-archive --project=PROJECT
SA=base14-archive@PROJECT.iam.gserviceaccount.com

# 3. Grant the roles on the bucket
gcloud storage buckets add-iam-policy-binding gs://BUCKET \
  --member="serviceAccount:$SA" --role=roles/storage.objectAdmin
gcloud storage buckets add-iam-policy-binding gs://BUCKET \
  --member="serviceAccount:$SA" --role=roles/storage.legacyBucketReader

# 4. Create the HMAC key
gcloud storage hmac create "$SA" --project=PROJECT
```

The last command prints the access ID and the secret. The secret is shown only
once.

</TabItem>
</Tabs>

### Send to base14

- The bucket name.
- The HMAC access ID and secret.

## Azure Blob Storage

Azure needs two credentials: a **storage account key**, which base14 uses to
write and read the archives, and a **service principal** with read-only access
to the storage account's settings, which base14 uses to check its lifecycle
management policy. The account key can't read that policy, so both are
required.

### What Matters

- **A dedicated storage account** that holds only the base14 archive. The
  account key grants access to the whole account, so don't share the account
  with other data.
- **Hierarchical namespace:** off.
- **Storage account key access:** on. If an Azure Policy in your organization
  turns it off, base14's key is refused.
- **Network access:** the public endpoint must be reachable by base14. Private
  endpoints alone don't work; ask base14 Support for its egress addresses if
  you restrict access by IP.
- **Access tier:** Hot, Cool or Cold. Not Archive.
- **Immutability:** no version-level immutability, time-based retention
  policy or legal hold.
- **Container:** private, created by you. base14 never creates one: if the
  container is missing, archiving stops until it is back.
- **Service principal:** the built-in **Reader** role on the storage account
  only. Reader can see the account's settings but not its data.

### Setup

<Tabs groupId="setup-method" queryString>
<TabItem value="console" label="Console" default>

#### Step 1: Create the storage account

1. In the [Azure portal](https://portal.azure.com), search for and select
   **Storage accounts**, then choose **Create**.
2. On the **Basics** tab:
   - choose the **Subscription** and **Resource group** (or create a new
     resource group);
   - enter a **Storage account name** (3–24 lowercase letters and numbers);
   - choose the **Region**;
   - for **Preferred storage type**, choose the Blob Storage option;
   - keep **Performance** at **Standard**, and choose the **Redundancy** you
     want.
3. On the **Advanced** tab:
   - leave **Enable hierarchical namespace** cleared;
   - set **Access tier** to **Hot** (or **Cool** or **Cold**).
4. On the **Networking** tab, keep **Public network access** enabled. If you
   limit it to selected networks, add base14's egress addresses.
5. On the **Data protection** tab, keep the defaults, and leave
   **Enable version-level immutability support** cleared.
6. On the **Security** tab:
   - keep **Require secure transfer for REST API operations** selected;
   - clear **Allow enabling anonymous access on individual containers**;
   - keep **Enable storage account key access** selected;
   - keep **Minimum TLS version** at **Version 1.2**.
7. On the **Encryption** and **Tags** tabs, keep the defaults or follow your
   organization's rules.
8. On **Review + create**, wait for validation to pass and choose **Create**.

#### Step 2: Create the container

1. Open the storage account.
2. In the left menu, under **Data storage**, choose **Containers**.
3. Choose **+ Container**.
4. Enter a **Name** (3–63 lowercase letters, digits and hyphens), keep
   **Anonymous access level** at **Private (no anonymous access)**, and choose
   **Create**.

#### Step 3: Copy a storage account key

1. In the storage account's left menu, under **Security + networking**, choose
   **Access keys**.
2. Choose **Show keys**.
3. Under **key1**, copy the **Key** value (not the connection string).

#### Step 4: Register an application

1. Sign in to the [Microsoft Entra admin center](https://entra.microsoft.com)
   with at least the **Application Developer** role.
2. Browse to **Entra ID** → **App registrations** and choose **New
   registration**.
3. Enter a **Name**, for example `base14-archive-reader`.
4. Under **Supported account types**, choose the single-tenant option
   (accounts in this organizational directory only).
5. Leave **Redirect URI** empty and choose **Register**.
6. On the application's **Overview** page, copy the **Application (client) ID**
   and the **Directory (tenant) ID**.

#### Step 5: Create a client secret

1. In the application, choose **Certificates & secrets** → **Client
   secrets** → **New client secret**.
2. Enter a **Description**, for example `base14 archive`, choose an
   **Expires** period (at most 24 months), and choose **Add**.
3. Copy the secret's **Value** (not the **Secret ID**). It's shown only until
   you leave the page.

#### Step 6: Assign the Reader role on the storage account

1. In the [Azure portal](https://portal.azure.com), open the storage account.
2. Choose **Access control (IAM)**, then **Add** → **Add role assignment**.
3. On the **Role** tab, under **Job function roles**, search for and select
   **Reader**. Choose **Next**.
4. On the **Members** tab, keep **Assign access to** at **User, group, or
   service principal**, choose **+ Select members**, search for
   `base14-archive-reader`, select it, and choose **Select**.
5. Choose **Review + assign**, then **Review + assign** again.
6. On the storage account's **Overview** page, copy the **Subscription ID** and
   the **Resource group** from **Essentials**.

</TabItem>
<TabItem value="cli" label="CLI">

Replace `RG`, `ACCOUNT`, `REGION` and `CONTAINER`:

```bash
# 1. Create the storage account
az storage account create --resource-group RG --name ACCOUNT \
  --location REGION --kind StorageV2 --sku Standard_LRS \
  --access-tier Hot --allow-shared-key-access true \
  --allow-blob-public-access false --min-tls-version TLS1_2 --hns false

# 2. Create the container
az storage container create --account-name ACCOUNT --name CONTAINER \
  --auth-mode login

# 3. Print key1
az storage account keys list --resource-group RG --account-name ACCOUNT \
  --query "[0].value" --output tsv

# 4. Create the service principal with Reader on the storage account
ACCOUNT_ID=$(az storage account show --resource-group RG --name ACCOUNT \
  --query id --output tsv)
az ad sp create-for-rbac --name base14-archive-reader \
  --role Reader --scopes "$ACCOUNT_ID"

# 5. Print the subscription ID
az account show --query id --output tsv
```

`create-for-rbac` registers the application, creates a client secret and
assigns the Reader role in one step. It prints the `appId` (client ID),
`password` (client secret) and `tenant` (tenant ID).

</TabItem>
</Tabs>

Send one storage account key only. To rotate it, send base14 the other key,
wait for base14 to confirm, and then regenerate the old one.

The client secret expires. Send base14 a new one before it does: until then,
base14 can't check the lifecycle policy.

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
