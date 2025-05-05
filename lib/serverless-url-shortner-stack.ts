import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import BackendStack from "./stacks/backend-stack";
import CachingStack from "./stacks/caching-stack";

export class ServerlessUrlShortenerStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    new BackendStack(this, "BackendStack", {
      env: {
        account: "891067072053",
        region: "us-west-2",
      },
    });
    new CachingStack(this, "CachingStack", {
      env: {
        account: "891067072053",
        region: "us-west-2",
      },
    });
  }
}
