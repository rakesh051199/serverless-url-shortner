import * as cdk from "aws-cdk-lib";
import * as apiGateway from "aws-cdk-lib/aws-apigateway";
import { Construct } from "constructs";
import * as lambdaNodeJs from "aws-cdk-lib/aws-lambda-nodejs";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as docdb from "aws-cdk-lib/aws-docdb";
import * as ec2 from "aws-cdk-lib/aws-ec2";

export default class BackendStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);

        const { cluster, vpc, securityGroup } = this.createDocumentDBCluster();
        const createShortUrl = this.createLambda(
            vpc,
            securityGroup,
            "createShortUrl",
            "create-short-url",
            {
                MONGODB_URI: cluster.clusterEndpoint.socketAddress,
                MONGODB_USERNAME: "docdbmaster",
                MONGO_DB_PASSWORD: "rakesh@12345",
                BASE_URL: "https://short.ly",
            },
        );
        const redirectUrl = this.createLambda(
            vpc,
            securityGroup,
            "redirectUrl",
            "redirect-url",
            {},
        );
        const api = this.createApiGateway(createShortUrl, redirectUrl);

        new cdk.CfnOutput(this, "ApiEndpoint", {
            value: api.url ?? "Something went wrong with the deploy",
            description: "The URL of the API Gateway endpoint",
            exportName: "ApiEndpoint",
        });
        new cdk.CfnOutput(this, "DocumentDBClusterEndpoint", {
            value: cluster.clusterEndpoint.hostname,
            description: "The endpoint of the DocumentDB cluster",
            exportName: "DocumentDBClusterEndpoint",
        });
    }

    private createLambda(
        vpc: ec2.IVpc,
        securityGroup: ec2.ISecurityGroup,
        name: string,
        handler: string,
        environment?: { [key: string]: string },
    ) {
        return new lambdaNodeJs.NodejsFunction(this, name, {
            runtime: lambda.Runtime.NODEJS_22_X,
            entry: `services/backend/handlers/${handler}.ts`,
            handler: "handler",
            vpc,
            securityGroups: [securityGroup],
            vpcSubnets: {
                subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
            },
            environment,
        });
    }

    private createApiGateway(
        createShortUrl: lambda.IFunction,
        redirectUrl: lambda.IFunction,
    ) {
        const api = new apiGateway.RestApi(this, "urlShortenerApi", {
            restApiName: "URL Shortener Service",
            description: "This service shortens URLs.",
        });

        const createShortUrlIntegration = new apiGateway.LambdaIntegration(
            createShortUrl,
        );
        const redirectUrlIntegration = new apiGateway.LambdaIntegration(
            redirectUrl,
        );

        const shortUrlResource = api.root.addResource("shorten");
        shortUrlResource.addMethod("POST", createShortUrlIntegration);

        const redirectResource = api.root.addResource("{shortCode}");
        redirectResource.addMethod("GET", redirectUrlIntegration);
        return api;
    }

    private createDocumentDBCluster() {
        const vpc = ec2.Vpc.fromLookup(this, "rk-vpc", {
            vpcId: "vpc-03a0376d9b831da0d",
        });

        const securityGroup = new ec2.SecurityGroup(this, "DocDBSecurityGroup", {
            vpc,
            description: "Allow MongoDB access",
            allowAllOutbound: true,
        });

        securityGroup.addIngressRule(
            ec2.Peer.anyIpv4(),
            ec2.Port.tcp(27017),
            "Allow MongoDB access from anywhere",
        );

        // Create the cluster
        const cluster = new docdb.DatabaseCluster(this, "DocumentDBCluster", {
            masterUser: {
                username: "docdbmaster",
                password: cdk.SecretValue.unsafePlainText("Rakesh12345!"),
            },
            instanceType: ec2.InstanceType.of(
                ec2.InstanceClass.T3,
                ec2.InstanceSize.MEDIUM,
            ),
            vpc,
            securityGroup,
            instances: 1,
            vpcSubnets: {
                subnets: [
                    ec2.Subnet.fromSubnetId(this, "Subnet1", "subnet-0e268fcf8f293622f"),
                    ec2.Subnet.fromSubnetId(this, "Subnet2", "subnet-0932d1b3932a96c24"),
                ],
            },
        });
        return { cluster, securityGroup, vpc };
    }
}
