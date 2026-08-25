import { config } from "./config/config";
import { createApp } from "./app";
import { logger } from "./common/logger/logger";

const app = createApp();

app.listen(config.port, () => {
  logger.info(`API listening on port ${config.port}`);
});
