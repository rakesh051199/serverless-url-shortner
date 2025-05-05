import * as cdk from "aws-cdk-lib";
import * as apiGateway from "aws-cdk-lib/aws-apigateway";
import { Construct } from "constructs";
import * as lambdaNodeJs from "aws-cdk-lib/aws-lambda-nodejs";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as dynamoDB from "aws-cdk-lib/aws-dynamodb";
import * as ec2 from "aws-cdk-lib/aws-ec2";

export default class BackendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const vpc = ec2.Vpc.fromLookup(this, "serverless-vpc", {
      vpcId: "vpc-03a0376d9b831da0d",
    });
    const securityGroup = new ec2.SecurityGroup(
      this,
      "RedirectLambdaSecurityGroup",
      {
        vpc,
        allowAllOutbound: true,
        description: "Security group for Lambda functions",
      },
    );

    const urlMappingsTable = this.createDynamoDB();
    const createShortUrl = this.createLambda(
      "createShortUrl",
      "create-short-url",
      {
        URLS_TABLE: urlMappingsTable.tableName,
        BASE_URL: "https://k39sqba458.execute-api.us-west-2.amazonaws.com/prod",
      },
    );
    const redirectUrl = this.createLambda(
      "redirectUrl",
      "redirect-url",
      {
        URLS_TABLE: urlMappingsTable.tableName,
        BASE_URL: "https://k39sqba458.execute-api.us-west-2.amazonaws.com/prod",
      },
      vpc,
      securityGroup,
    );
    const tokenAuthorizerLambda = this.createLambda(
      "tokenAuthorizer",
      "jwt-authorizer",
      {
        JWT_SECRET: "my-temp-auth-key",
      },
    );
    const userManagementLambda = this.createLambda(
      "userManagement",
      "user-management",
      {
        URLS_TABLE: urlMappingsTable.tableName,
        JWT_SECRET: "my-temp-auth-key",
      },
    );
    urlMappingsTable.grantReadWriteData(createShortUrl);
    urlMappingsTable.grantReadData(redirectUrl);
    urlMappingsTable.grantReadWriteData(userManagementLambda);
    const api = this.createApiGateway(
      createShortUrl,
      redirectUrl,
      tokenAuthorizerLambda,
      userManagementLambda,
    );

    new cdk.CfnOutput(this, "ApiEndpoint", {
      value: api.url ?? "Something went wrong with the deploy",
      description: "The URL of the API Gateway endpoint",
      exportName: "ApiEndpoint",
    });
  }

  private createLambda(
    name: string,
    handler: string,
    environment?: { [key: string]: string },
    vpc?: ec2.IVpc,
    securityGroup?: ec2.ISecurityGroup,
  ) {
    const lambdaProps: lambdaNodeJs.NodejsFunctionProps = {
      runtime: lambda.Runtime.NODEJS_22_X,
      entry: `services/backend/handlers/${handler}.ts`,
      handler: "handler",
      environment,
      ...(vpc && { vpc }), // Add vpc if provided
      ...(securityGroup && { securityGroups: [securityGroup] }), // Add securityGroups if provided
    };

    return new lambdaNodeJs.NodejsFunction(this, name, lambdaProps);
  }

  private createApiGateway(
    createShortUrl: lambdaNodeJs.NodejsFunction,
    redirectUrl: lambdaNodeJs.NodejsFunction,
    tokenAuthorizerLambda: lambdaNodeJs.NodejsFunction,
    userManagementLambda: lambdaNodeJs.NodejsFunction,
  ) {
    const api = new apiGateway.RestApi(this, "urlShortenerApi", {
      restApiName: "URL Shortener Service",
      defaultCorsPreflightOptions: {
        allowOrigins: apiGateway.Cors.ALL_ORIGINS,
        allowMethods: apiGateway.Cors.ALL_METHODS,
        allowHeaders: apiGateway.Cors.DEFAULT_HEADERS,
        statusCode: 204,
        allowCredentials: true,
      },
    });

    const createShortUrlIntegration = new apiGateway.LambdaIntegration(
      createShortUrl,
    );
    const redirectUrlIntegration = new apiGateway.LambdaIntegration(
      redirectUrl,
    );
    const userManagementIntegration = new apiGateway.LambdaIntegration(
      userManagementLambda,
    );

    const tokenAuthorizer = new apiGateway.TokenAuthorizer(
      this,
      "TokenAuthorizer",
      {
        handler: tokenAuthorizerLambda,
        identitySource: apiGateway.IdentitySource.header("Authorization"),
        resultsCacheTtl: cdk.Duration.minutes(0),
      },
    );

    const shortUrlResource = api.root.addResource("shorten");
    shortUrlResource.addMethod("POST", createShortUrlIntegration, {
      authorizer: tokenAuthorizer,
      authorizationType: tokenAuthorizer
        ? apiGateway.AuthorizationType.CUSTOM
        : undefined,
    });

    const redirectResource = api.root.addResource("{shortCode}");
    redirectResource.addMethod("GET", redirectUrlIntegration);
    const userManagementResource = api.root
      .addResource("user")
      .addResource("{userAction}");
    userManagementResource.addMethod("POST", userManagementIntegration);

    return api;
  }

  private createDynamoDB() {
    const urls_table = new dynamoDB.Table(this, "shortenedUrlsTable", {
      partitionKey: { name: "PK", type: dynamoDB.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamoDB.AttributeType.STRING },
      tableName: "shortenedUrlsTable",
      billingMode: dynamoDB.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    urls_table.addGlobalSecondaryIndex({
      indexName: "emailIndex",
      partitionKey: { name: "email", type: dynamoDB.AttributeType.STRING },
      projectionType: dynamoDB.ProjectionType.ALL,
    });
    return urls_table;
  }
}
