# VIT Bhopal Lost & Found: Manual Mode vs Easy Mode

One app folder (`app/`), deployed twice.

```
vit-lost-found/
├── app/                      <- the SAME code for both modes
│   ├── server.js             Express API + serves the frontend
│   ├── db.js                 the only file that knows RDS vs Amplify Postgres
│   ├── storage.js            S3 photos (BUCKET_NAME / BUCKET_REGION in both modes)
│   ├── migrations/           one SQL schema file, used by both modes
│   ├── public/               phone UI + big-screen UI (/?screen)
│   └── amplify.jsonc         Easy Mode config (ignored on EC2)
└── manual-mode-infra/        CDK: VPC, EC2, RDS, S3, IAM, security groups

vit-lost-found-fallback/      <- sibling folder: a pre-deployed copy for stage emergencies
└── app/                      same code, amplify.jsonc name = vit-lost-found-fallback
```

| | Manual Mode | Easy Mode |
|---|---|---|
| Server | EC2 t3.micro you launch, patch and restart | Amplify runs `server.js` for you |
| Database | RDS PostgreSQL you create in a private subnet | Amplify managed PostgreSQL |
| Photos | S3 bucket | The **same** S3 bucket, connected with one command |
| Permissions | IAM role you write | Least-privilege permissions added for you |
| Network | VPC, subnets, 2 security groups | Nothing to configure |
| URL | `http://<public-ip>` ("Not secure") | `https://...` with a managed certificate |

Code that changes between modes: **zero lines**. `db.js` picks the database from environment variables.

---

## Manual Mode (do this the day before)

Prereqs: Node.js 22+, AWS CLI v2, CDK bootstrapped in the region (`npx cdk bootstrap`).

```bash
cd manual-mode-infra
npm install
npx cdk deploy -c adminKey=<pick-a-secret>
```

Takes about 10-15 minutes (RDS is the slow part). Outputs:

- `AppUrl`: put this in the QR code for phones
- `BigScreenUrl`: open on the projector (`?screen&key=<adminKey>` adds remove buttons)
- `PhotosBucket`: you need this for Easy Mode

Give the server 2-3 minutes after the stack finishes to install Node and start.

**"Under the hood" console tour on stage:** EC2 instance -> its security group (port 80) -> IAM role -> RDS instance (private, no public access) -> its security group (5432 only from the web server) -> S3 bucket `manual/` folder with the student's photo.

## Easy Mode

Prereqs: latest AWS CLI v2 (`aws amplifygen3` is part of it). Check that the region works:

```bash
aws amplifygen3 app list --region us-east-1
```

If it says `Amplify is not available in the <region> Region`, pick a region where it is and use that for both modes.

**The day before** (the first deploy with a database can sit in `Queued` for a while, up to an hour, while the database is created):

```bash
cd app
aws amplifygen3 create          # reads amplify.jsonc, creates the app + its IAM roles
aws amplifygen3 deploy          # creates the managed Postgres, applies migrations/, prints the URL
aws amplifygen3 app get --app vit-lost-found --output json   # Backend.Status should be READY
```

Optional, for the stage remove button (pipe the value in, then redeploy so it takes effect):

```bash
printf %s "<your-secret>" | aws amplifygen3 var set ADMIN_KEY --secret
aws amplifygen3 deploy
```

**On stage** (the live part takes about a minute):

```bash
# 1. Reuse the Manual Mode bucket. Amplify adds the IAM permissions and sets BUCKET_NAME/BUCKET_REGION.
aws amplifygen3 integration connect s3 --name photos --id <PhotosBucket>

# 2. Deploy (an integration takes effect on the next deploy)
aws amplifygen3 deploy
```

Open the printed URL, add `/?screen` on the projector, and the badge switches to **⚡ Easy Mode · Amplify**.
In the S3 console you'll now see `manual/` and `easy/` folders side by side in the same bucket.

Note: the database is the same engine and the same schema file, but a separate database. Items posted in Manual Mode stay in RDS; Easy Mode starts with an empty list.

## Fallback app (deploy now, keep it running)

A second Amplify app with the same code, already deployed and connected to the same photo bucket.
If the live deploy fails on stage, switch to it. It shows the same **⚡ Easy Mode · Amplify** badge, so nobody notices.

It lives in `../vit-lost-found-fallback/app`. The only difference is `"name": "vit-lost-found-fallback"` in `amplify.jsonc`,
which makes it a separate app with its own URL and its own database.

```bash
cd "/Users/jatimeh/Desktop/DA_content/session/bhopal scd vit 26/vit-lost-found-fallback/app"
export AWS_REGION=us-east-1
export AWS_PAGER=""
aws login

# 1. Create and deploy (the first deploy can sit in Queued while its database is created)
aws amplifygen3 create
aws amplifygen3 deploy

# 2. Connect the same photos bucket (reuses the existing "photos" integration)
aws amplifygen3 integration connect --name photos --app vit-lost-found-fallback

# 3. Admin key for the remove buttons
printf %s "<your-secret>" | aws amplifygen3 var set ADMIN_KEY --secret --app vit-lost-found-fallback

# 4. Deploy again so the bucket and the secret take effect
aws amplifygen3 deploy
```

Check it: open `<fallback-url>/?screen&key=<your-secret>` and post one item with a photo.

Notes:
- The free Basic plan allows **2 backends**. The stage app plus this fallback uses both. A backend limit error on `create` or `deploy` means exactly that.
- **Never disconnect the fallback from the bucket.** The stage disconnect/connect only touches the main app (`-e preview`, run from `vit-lost-found/app`).
- Keep the fallback's `/?screen&key=...` URL open in a hidden browser tab before you go on stage.
- **If the live deploy fails:** switch to that tab, make a QR code from the fallback URL (or just use the one on its big screen), and keep going.

## Rehearse locally (optional)

With Docker running: `aws amplifygen3 local init --type fullstack` keeps your `deploy` block but rewrites `amplify.jsonc`, so check it afterwards. `aws amplifygen3 local run` then starts a local Postgres and the app.

## Stage tips

- Volunteer uses **mobile data**, not venue WiFi.
- Backup: post from a second browser tab on your laptop.
- Backup for the live deploy: the fallback app's `/?screen&key=...` tab (see **Fallback app**).
- Pre-post 2-3 items so the screen isn't empty.
- Keep the `?screen&key=...` tab open in case someone posts something rude.

## Cleanup (after the event)

Run everything from the `app/` folder, in the account and region you deployed to.

```bash
cd "/Users/jatimeh/Desktop/DA_content/session/bhopal scd vit 26/vit-lost-found/app"
export AWS_REGION=us-east-1
export AWS_PAGER=""
```

### Just clearing rehearsal posts? Don't delete anything

This keeps the app, its URL and your QR code:

```bash
aws amplifygen3 db query "truncate public.items"
```

### 1. Delete the Easy Mode (Amplify) apps (stage app and fallback)

Warning: `app delete` cannot be undone. It deletes the website, all environments and deployments,
the IAM roles the CLI created, and the managed Postgres database with its automated backups
(no final snapshot). It does NOT delete the S3 integration or the CloudWatch log groups.

```bash
# See which integrations the app uses
aws amplifygen3 integration list

# Disconnect the S3 integration from BOTH apps (delete is refused while it is still connected anywhere)
aws amplifygen3 integration disconnect --name photos -e preview
aws amplifygen3 integration disconnect --name photos -e preview --app vit-lost-found-fallback

# Delete both apps, their environments, IAM roles and databases
aws amplifygen3 app delete --app vit-lost-found --yes
aws amplifygen3 app delete --app vit-lost-found-fallback --yes

# Delete the integration (removes only the link: the bucket and photos stay)
aws amplifygen3 integration delete --name photos --yes

# Delete the log groups app delete leaves behind (this prefix matches both apps)
for LG in $(aws logs describe-log-groups --log-group-name-prefix /aws/amplifygen3/vit-lost-found \
  --query "logGroups[].logGroupName" --output text); do
  aws logs delete-log-group --log-group-name "$LG"
done

# Check: should print "No apps found in this account and region."
aws amplifygen3 app list
```

### 2. Delete Manual Mode (EC2, RDS, VPC, IAM) and the photo bucket

```bash
# Save the bucket name BEFORE destroying the stack (the stack output disappears with it)
BUCKET=$(aws cloudformation describe-stacks --stack-name VitLostFoundManualMode \
  --query "Stacks[0].Outputs[?OutputKey=='PhotosBucket'].OutputValue" --output text)
echo $BUCKET

cd ../manual-mode-infra && npx cdk destroy      # bucket is kept on purpose (RETAIN)

# Empty and delete the bucket (permanently deletes every photo)
aws s3 rb s3://$BUCKET --force

# Check: should say "Stack with id VitLostFoundManualMode does not exist"
aws cloudformation describe-stacks --stack-name VitLostFoundManualMode
```

Your local `app/` folder is untouched. Running `aws amplifygen3 create` and `deploy` again later gives a new, empty database.


# BUCKET=$(aws cloudformation describe-stacks --stack-name VitLostFoundManualMode \
  --query "Stacks[0].Outputs[?OutputKey=='PhotosBucket'].OutputValue" --output text)