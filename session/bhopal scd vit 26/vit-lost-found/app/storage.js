// S3 for photos. Same variable names in both modes:
// Amplify's S3 integration sets BUCKET_NAME and BUCKET_REGION, and the EC2 setup copies that.
// No access keys: EC2 uses its IAM instance role, Amplify uses the environment role.
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({ region: process.env.BUCKET_REGION });
const Bucket = process.env.BUCKET_NAME;

export function putPhoto(key, body, contentType) {
  return s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }));
}

export function getPhoto(key) {
  return s3.send(new GetObjectCommand({ Bucket, Key: key }));
}
