import logger from "../utils/logger";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  GetCommand,
  DynamoDBDocumentClient,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

const dynamoDbClient = new DynamoDBClient({ region: "us-west-2" });
const dynamoDb = DynamoDBDocumentClient.from(dynamoDbClient);
async function handler(event: any, context: any) {
  logger.info("Create short URL handler invoked", { event, context });
  try {
    const { originalUrl, userId } = JSON.parse(event.body);
    logger.info("Parsed event body", { originalUrl, userId });
    await validateUser(userId);
    await validateUrl(originalUrl);
    const shortUrl = await createShortUrl(originalUrl, userId);
    logger.info("Short URL created", { shortUrl });
    return {
      statusCode: 200,
      body: JSON.stringify({ shortUrl }),
    };
  } catch (error) {
    logger.error("Error creating short URL", { error });
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Internal Server Error" }),
    };
  }
}

async function validateUser(userId: string) {
  // Placeholder for user validation logic
  logger.info("Validating user", { userId });
  // Simulate user validation
  if (!userId) {
    throw new Error("User not authenticated");
  }
  const user = await dynamoDb.send(
    new GetCommand({
      TableName: process.env.URLS_TABLE,
      Key: {
        PK: `USER#${userId}`,
        SK: `PROFILE`,
      },
    }),
  );
  if (!user) {
    throw new Error("User not authorized");
  }
  logger.info("User authorized", { userId });
  return user;
}
async function validateUrl(originalUrl: string) {
  // Placeholder for URL validation logic
  logger.info("Validating URL", { originalUrl });
  const urlRegex = /^(https?:\/\/[^\s$.?#].[^\s]*)$/;
  if (!urlRegex.test(originalUrl)) {
    throw new Error("Invalid URL");
  }
  logger.info("URL is valid", { originalUrl });
  return true;
}
async function createShortUrl(originalUrl: string, userId: string) {
  // Placeholder for short URL creation logic
  logger.info("Creating short URL", { originalUrl, userId });
  const shortUrl = `${process.env.BASE_URL}/${Math.random().toString(36).substring(2, 8)}`;
  // Simulate saving to database
  await dynamoDb.send(
    new PutCommand({
      TableName: process.env.URLS_TABLE,
      Item: {
        PK: `USER#${userId}`,
        SK: `URL#${shortUrl}`,
        originalUrl,
        createdAt: new Date().toISOString(),
      },
    }),
  );
  logger.info("Short URL saved to database", { shortUrl });
  return shortUrl;
}

export { handler };
