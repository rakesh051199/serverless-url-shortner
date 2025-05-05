import * as elasticache from "aws-cdk-lib/aws-elasticache";
import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as ec2 from "aws-cdk-lib/aws-ec2";

export default class CachingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const vpc = ec2.Vpc.fromLookup(this, "rk-vpc", {
      vpcId: "vpc-03a0376d9b831da0d",
    });

    const subnetGroup = new elasticache.CfnSubnetGroup(
      this,
      "RedisSubnetGroup",
      {
        description: "Subnet group for Redis",
        subnetIds: vpc.privateSubnets.map((subnet) => subnet.subnetId),
      },
    );
    const securityGroup = new ec2.SecurityGroup(this, "RedisSecurityGroup", {
      vpc,
      allowAllOutbound: true,
      description: "Security group for Redis",
    });
    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(6379),
      "Allow Redis access from anywhere",
    );

    const redisCluster = new elasticache.CfnCacheCluster(this, "RedisCluster", {
      cacheNodeType: "cache.t2.micro",
      engine: "redis",
      numCacheNodes: 1,
      clusterName: "serverless-redis-cluster",
      vpcSecurityGroupIds: [securityGroup.securityGroupId], // Replace with your security group ID
      cacheSubnetGroupName: subnetGroup.ref, // Replace with your subnet group name
    });

    new cdk.CfnOutput(this, "RedisEndpoint", {
      value: redisCluster.attrRedisEndpointAddress,
      description: "The endpoint of the Redis cluster",
    });
  }
}
