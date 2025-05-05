import logger from "../utils/logger";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { GetCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import Redis from "ioredis";

const dynamoDbClient = new DynamoDBClient({ region: "us-west-2" });
const dynamoDb = DynamoDBDocumentClient.from(dynamoDbClient);
const redisClient = new Redis({
  host: "serverless-redis-cluster.o4hkj4.0001.usw2.cache.amazonaws.com",
  port: 6379,
  lazyConnect: true,
});

async function handler(event: any, context: any) {
  logger.info("Redirect handler invoked", { event, context });
  try {
    const userId = event.queryStringParameters?.userId;
    const shortCode = event.pathParameters?.shortCode;
    if (!shortCode) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Short code is required" }),
      };
    }
    const urlRegex = /^[a-zA-Z0-9]{6}$/;
    if (!urlRegex.test(shortCode)) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Invalid short code" }),
      };
    }
    logger.info("Short code and userId from parent", { shortCode, userId });

    // Check if the original URL is in Redis
    const redisKey = `shortcode:${shortCode}`;
    const cachedUrl = await redisClient.get(redisKey);
    if (cachedUrl) {
      logger.info("Cache hit", { cachedUrl });
      return {
        statusCode: 302,
        headers: {
          Location: cachedUrl,
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Allow-Credentials": "true",
        },
        body: JSON.stringify({ message: "Redirecting..." }),
      };
    }
    logger.info("Cache miss", { shortCode });

    const originalUrl = await getOriginalUrlFromDatabase(shortCode, userId);
    if (originalUrl) {
      await redisClient.set(redisKey, originalUrl, "EX", 3600); // Cache for 1 hour
      logger.info("Stored in cache", { originalUrl });
    } else {
      logger.info("Original URL not found in database", { shortCode });
    }
    if (!originalUrl) {
      return {
        statusCode: 404,
        body: JSON.stringify({ message: "URL not found" }),
      };
    }
    return {
      statusCode: 302,
      headers: {
        Location: originalUrl,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Credentials": "true",
      },
      body: JSON.stringify({ message: "Redirecting..." }),
    };
  } catch (error) {
    logger.error("Error during redirect", { error });
    return {
      statusCode: 500,
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
}

async function getOriginalUrlFromDatabase(
  shortCode: string,
  userId: string,
): Promise<string | null> {
  logger.info("Shortcode and userId", { shortCode, userId });
  const shortUrl = `${process.env.BASE_URL}/${shortCode}`;
  logger.info("Getting original URL from database", { shortUrl });

  const getOriginalUrl = await dynamoDb.send(
    new GetCommand({
      TableName: process.env.URLS_TABLE,
      Key: {
        PK: `USER#${userId}`,
        SK: `URL#${shortUrl}`,
      },
    }),
  );
  if (!getOriginalUrl.Item) {
    return null;
  }
  return getOriginalUrl.Item.originalUrl;
}

export { handler };
