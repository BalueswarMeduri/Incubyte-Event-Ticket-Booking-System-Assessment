import dotenv from "dotenv";
import { createApp } from "./src/app.js";

dotenv.config({ quiet: true });

const port = process.env.PORT || 3000;
const app = createApp();

app.listen(port, () => {
  console.log(`APIGateway running on port ${port}`);
});
