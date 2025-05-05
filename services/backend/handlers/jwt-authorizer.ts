import {
  APIGatewayAuthorizerResult,
  APIGatewayTokenAuthorizerEvent,
} from "aws-lambda";
import * as jwt from "jsonwebtoken";
import logger from "../utils/logger";

const SECRET_KEY = process.env.JWT_SECRET!;

export const handler = async (
  event: APIGatewayTokenAuthorizerEvent,
): Promise<APIGatewayAuthorizerResult> => {
  try {
    logger.info("Authorizing user", { event });

    // Extract the authToken from the Cookie header
    // Extract the token from the authorizationToken field
    const authHeader = event.authorizationToken!;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      logger.error("Authorization token is missing or invalid");
      throw new Error("Unauthorized, invalid token format");
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      logger.error("authToken not found in cookies");
      throw new Error("Unauthorized, token not found");
    }

    logger.info("Extracted authToken from cookies", { token });

    // Verify JWT
    const decoded: any = jwt.verify(token, SECRET_KEY);
    logger.info("Decoded JWT", { decoded });

    return {
      principalId: decoded.id ?? "unknown",
      policyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Action: "execute-api:Invoke",
            Effect: "Allow",
            Resource: event.methodArn,
          },
        ],
      },
      context: { userId: decoded.id ?? "unknown", role: decoded.role },
    };
  } catch (error) {
    logger.error("User unauthorized", { error });

    return {
      principalId: "unauthorized",
      policyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Action: "execute-api:Invoke",
            Effect: "Deny",
            Resource: event.methodArn,
          },
        ],
      },
    };
  }
};
