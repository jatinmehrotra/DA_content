import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as iam from "aws-cdk-lib/aws-iam";
import { Asset } from "aws-cdk-lib/aws-s3-assets";
import * as path from "path";

/**
 * MANUAL MODE: everything you build and own yourself.
 *   EC2            -> runs the Node.js app
 *   S3             -> stores item photos
 *   RDS PostgreSQL -> stores item details
 *   IAM role       -> lets EC2 use S3 without access keys
 *   Security groups-> port 80 open to the world, port 5432 open ONLY to the EC2 server
 */
export class ManualModeStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const adminKey: string = this.node.tryGetContext("adminKey") ?? "";

    // Network: public subnet for the server, isolated subnet for the database. No NAT gateway (saves money).
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: "public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: "database", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // S3: private bucket for photos. RETAIN, because Easy Mode reuses this same bucket.
    const photos = new s3.Bucket(this, "Photos", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // Security groups ("the hostel gate guards")
    const webSg = new ec2.SecurityGroup(this, "WebSg", { vpc, description: "Lost & Found web server" });
    webSg.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), "HTTP from anyone");

    const dbSg = new ec2.SecurityGroup(this, "DbSg", { vpc, description: "Lost & Found database" });
    dbSg.addIngressRule(webSg, ec2.Port.tcp(5432), "Postgres only from the web server");

    // RDS PostgreSQL
    const db = new rds.DatabaseInstance(this, "Db", {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_16 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [dbSg],
      databaseName: "lostfound",
      credentials: rds.Credentials.fromGeneratedSecret("lostfound_admin"),
      allocatedStorage: 20,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: cdk.Duration.days(1),
      deletionProtection: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // IAM: the server's identity. No access keys in code.
    const role = new iam.Role(this, "AppServerRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
      description: "Lost & Found EC2 server: read/write photos, read DB password",
    });
    photos.grantReadWrite(role);
    db.secret!.grantRead(role);
    // Session Manager: open a shell on the server from the EC2 console (no SSH, no port 22)
    role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore"));

    // The app code (../app) is zipped and uploaded by CDK, then the server downloads it at boot
    const code = new Asset(this, "AppCode", {
      path: path.join(__dirname, "..", "..", "app"),
      exclude: ["node_modules", ".amplify", ".secrets", "amplify.local.json", ".env*"],
    });
    code.grantRead(role);

    const userData = ec2.UserData.forLinux();
    // Send every boot step to the EC2 console log, so get-console-output shows progress and errors
    userData.addCommands(
      "exec > >(tee -a /var/log/lostfound-boot.log | logger -t lostfound -s 2>/dev/console) 2>&1",
      "echo 'lostfound: boot v2 starting'"
    );
    const zip = userData.addS3DownloadCommand({ bucket: code.bucket, bucketKey: code.s3ObjectKey });
    userData.addCommands(
      "set -euxo pipefail",
      "echo 'lostfound: installing Node.js'",
      "dnf install -y nodejs22 nodejs22-npm unzip jq || dnf install -y nodejs npm unzip jq",
      "command -v node || ln -sf /usr/bin/node-22 /usr/local/bin/node",
      "command -v npm || ln -sf /usr/bin/npm-22 /usr/local/bin/npm",
      "mkdir -p /opt/lostfound",
      `unzip -o ${zip} -d /opt/lostfound`,
      "cd /opt/lostfound && npm install --omit=dev",
      "curl -fsSL -o /opt/lostfound/rds-ca.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem",
      `SECRET=$(aws secretsmanager get-secret-value --region ${this.region} --secret-id ${db.secret!.secretArn} --query SecretString --output text)`,
      "cat > /etc/lostfound.env <<EOF",
      "PORT=80",
      'PGHOST=$(echo "$SECRET" | jq -r .host)',
      'PGPORT=$(echo "$SECRET" | jq -r .port)',
      'PGDATABASE=$(echo "$SECRET" | jq -r .dbname)',
      'PGUSER=$(echo "$SECRET" | jq -r .username)',
      'PGPASSWORD=$(echo "$SECRET" | jq -r .password)',
      "PGSSLROOTCERT=/opt/lostfound/rds-ca.pem",
      `BUCKET_NAME=${photos.bucketName}`,
      `BUCKET_REGION=${this.region}`,
      `AWS_REGION=${this.region}`,
      `ADMIN_KEY=${adminKey}`,
      "EOF",
      "chmod 600 /etc/lostfound.env",
      "cat > /etc/systemd/system/lostfound.service <<'EOF'",
      "[Unit]",
      "Description=VIT Lost & Found",
      "After=network-online.target",
      "Wants=network-online.target",
      "[Service]",
      "EnvironmentFile=/etc/lostfound.env",
      "WorkingDirectory=/opt/lostfound",
      "ExecStart=/usr/bin/env node server.js",
      "Restart=always",
      "RestartSec=3",
      "User=ec2-user",
      "AmbientCapabilities=CAP_NET_BIND_SERVICE",
      "[Install]",
      "WantedBy=multi-user.target",
      "EOF",
      "chown ec2-user /etc/lostfound.env",
      "systemctl daemon-reload",
      "systemctl enable --now lostfound",
      "sleep 5",
      "systemctl is-active lostfound && echo 'lostfound: APP RUNNING on port 80' || (echo 'lostfound: APP FAILED'; journalctl -u lostfound --no-pager | tail -30)"
    );

    // EC2: "a computer in the cloud"
    const server = new ec2.Instance(this, "AppServer", {
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      associatePublicIpAddress: true,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      securityGroup: webSg,
      role,
      userData,
      requireImdsv2: true,
      userDataCausesReplacement: true,
    });
    server.node.addDependency(db);

    new cdk.CfnOutput(this, "AppUrl", { value: `http://${server.instancePublicIp}` });
    new cdk.CfnOutput(this, "BigScreenUrl", { value: `http://${server.instancePublicIp}/?screen` });
    new cdk.CfnOutput(this, "PhotosBucket", { value: photos.bucketName });
    new cdk.CfnOutput(this, "DbEndpoint", { value: db.dbInstanceEndpointAddress });
  }
}
