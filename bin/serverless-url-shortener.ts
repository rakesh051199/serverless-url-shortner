import * as cdk from "aws-cdk-lib";
import { ServerlessUrlShortenerStack } from "../lib/serverless-url-shortner-stack";

const app = new cdk.App();
new ServerlessUrlShortenerStack(app, "ServerlessUrlShortenerStack", {

});
