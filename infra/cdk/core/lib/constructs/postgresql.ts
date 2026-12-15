import {
  Instance,
  InstanceClass,
  InstanceSize,
  InstanceType,
  IVpc,
  IMachineImage,
  MachineImage,
  OperatingSystemType,
  Peer,
  Port,
  SecurityGroup,
  Subnet,
  SubnetType,
  UserData,
  Vpc,
} from "aws-cdk-lib/aws-ec2";
import { Construct } from "constructs";

import * as rds from "aws-cdk-lib/aws-rds";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { CfnOutput } from "aws-cdk-lib";
import { Types } from "../../../shared";
import { ManagedPolicy, Role, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { StringParameter } from "aws-cdk-lib/aws-ssm";

export interface PostgreSQLProps {
  vpc: IVpc;
  totalStorage: number;
  dbInstanceType: InstanceType;
  multiAz: boolean;
  dbSubnetType: SubnetType;
  nodeEnv: Types.NodeEnvironment;
  snapshotId: string;
}

/**
 * The jump box runs on a FIXED Amazon Linux 2 (arm64) image per environment. `AmazonLinuxImage` resolves the latest
 * image from SSM on every stack update, which silently replaced the jump box on the 2026-12-14 bedev deploy
 * (a `cdk diff` change set does not show it). Move to a newer image deliberately: change the id here, review the
 * change set (it shows a replacement of RYRDBSetup/JumpBox), and update `db:tunnel` in apps/api/package.json.
 * Override once with `-c jumpboxAmi=ami-...`.
 */
const JUMPBOX_AMI: Partial<Record<Types.NodeEnvironment, string>> = {
  development: "ami-007d8aa8826948c8a", // i-08c99449d4857a4a7
  production: "ami-074530ec0acc5c63b", // i-00978775490d34182
};

function pinnedJumpboxImage(scope: Construct, nodeEnv: Types.NodeEnvironment): IMachineImage {
  const imageId = (scope.node.tryGetContext("jumpboxAmi") as string | undefined) ?? JUMPBOX_AMI[nodeEnv];
  if (!imageId) {
    throw new Error(`No pinned jump box AMI for "${nodeEnv}". Add it to JUMPBOX_AMI or pass -c jumpboxAmi=ami-...`);
  }
  return {
    getImage: () => ({ imageId, osType: OperatingSystemType.LINUX, userData: UserData.forLinux() }),
  };
}

export class PostgreSQL extends Construct {
  /** Security group of the API/web instances (the ALB reaches the Nest API on 8081 through it). */
  readonly ec2SecurityGroup: SecurityGroup;

  constructor(scope: Construct, id: string, props: PostgreSQLProps) {
    super(scope, id);

    // Templated secret with username and password fields
    const templatedSecret = new secretsmanager.Secret(this, "RDSSecret", {
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: "postgres" }),
        generateStringKey: "password",
        excludeCharacters: "/@\"'(){}[]`",
      },
    });

    // Create EC2 Security Group..

    const ec2SecurityGroup = new SecurityGroup(this, "EC2SecurityGroup", {
      vpc: props.vpc,
      allowAllOutbound: true,
      description: "Security group for EC2 instances",
    });
    this.ec2SecurityGroup = ec2SecurityGroup;
    // Allow access from the
    ec2SecurityGroup.addIngressRule(Peer.anyIpv4(), Port.tcp(8080));

    ec2SecurityGroup.addIngressRule(Peer.anyIpv4(), Port.tcp(80));

    const dbSecurityGroup = new SecurityGroup(this, "RDSSecurityGroup", {
      vpc: props.vpc,
      description: "Allow access to DB",
      allowAllOutbound: true,
    });

    dbSecurityGroup.addIngressRule(
      ec2SecurityGroup,
      Port.tcp(5432), 
      "Allow access to db"
    );

    // Using the templated secret as credentials

    // const dbProps: rds.DatabaseInstanceProps = {
    //   engine: rds.DatabaseInstanceEngine.POSTGRES,
    //   instanceType: props.dbInstanceType,
    //   credentials: {
    //     username: templatedSecret
    //       .secretValueFromJson("username")
    //       .unsafeUnwrap(),
    //     password: templatedSecret.secretValueFromJson("password"),
    //   },
    //   allocatedStorage: props.totalStorage,
    //   databaseName: `rentyourride${props.nodeEnv.toUpperCase()}`,
    //   vpc: props.vpc,
    //   securityGroups: [dbSecurityGroup],
    //   multiAz: props.multiAz,
    //   vpcSubnets: {
    //     subnetType: props.dbSubnetType,
    //   },
    // };

    // const instance = new rds.DatabaseInstance(
    //   this,
    //   "PostgresInstance",
    //   dbProps
    // );


    const dbProps: rds.DatabaseInstanceFromSnapshotProps = {
      snapshotIdentifier: props.snapshotId,
      engine: rds.DatabaseInstanceEngine.POSTGRES,
      instanceType: props.dbInstanceType,
      credentials: rds.SnapshotCredentials.fromSecret(templatedSecret),
    
      allocatedStorage: props.totalStorage,
      //databaseName: `rentyourride${props.nodeEnv.toUpperCase()}`,
      vpc: props.vpc,
      securityGroups: [dbSecurityGroup],
      multiAz: props.multiAz,
      vpcSubnets: {
        subnetType: props.dbSubnetType,
      },
    };

    const instance = new rds.DatabaseInstanceFromSnapshot(this, 'PostgresInstance', dbProps);

    // JUMPBOX SETUP
    //if (props.nodeEnv !== "development") {
      const ssmRole = new Role(this, "SSMRole", {
        assumedBy: new ServicePrincipal("ec2.amazonaws.com"),
        managedPolicies: [
          ManagedPolicy.fromAwsManagedPolicyName(
            "AmazonSSMManagedInstanceCore"
          ), // Allow SSM access
        ],
      });

      const jumpboxSecurityGroup = new SecurityGroup(
        this,
        "JumpboxSecurityGroup",
        {
          vpc: props.vpc,
          description: "Security group for the Jumpbox (Bastion Host)",
          allowAllOutbound: true, // Allow outbound traffic by default (optional)
        }
      );

      const jumpbox = new Instance(this, "JumpBox", {
        instanceType: InstanceType.of(InstanceClass.T4G, InstanceSize.MICRO),
        machineImage: pinnedJumpboxImage(this, props.nodeEnv),
        vpc: props.vpc,
        vpcSubnets: { subnetType: SubnetType.PUBLIC },
        securityGroup: jumpboxSecurityGroup,
        role: ssmRole, // This role should have SSM permissions
      });

      jumpbox.role.addManagedPolicy(
        ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore")
      );

      dbSecurityGroup.addIngressRule(
        jumpboxSecurityGroup, // Allow traffic from the jumpbox security group
        Port.tcp(5432),
        "Allow jumpbox to access PostgreSQL"
      );
    //}



    new StringParameter(this, 'DbEndpointParam', {
      parameterName: '/db/endpoint',
      stringValue: instance.dbInstanceEndpointAddress,
    });

    // new CfnOutput(this, "PostgreSQLURL", {
    //   key: "PostgresqlUrl",
    //   value: instance.dbInstanceEndpointAddress,
    //   exportName: "PostgresqlUrl",

    // });

    new CfnOutput(this, "PostgreSQLSecret", {
      key: "PostgreSQLSecret",
      value: templatedSecret.secretArn,
      exportName: "PostgreSQLSecret",
    });

    new CfnOutput(this, "EC2SecurityGroupAccess", {
      exportName: "EC2SecurityGroupId",
      value: ec2SecurityGroup.securityGroupId,
      description: "EC2 Security Group with RDS Access",
    });
  }
}
