#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { ManualModeStack } from "../lib/manual-mode-stack";

const app = new cdk.App();
new ManualModeStack(app, "VitLostFoundManualMode", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "ap-south-1",
  },
});
