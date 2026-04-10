const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const { PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");
const mime = require("mime-types");
const Redis = require("ioredis");

const publisher = new Redis(process.env.REDIS_URL);

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.ECSCLIENT_ACCESS_KEY_ID,
    secretAccessKey: process.env.ECSCLIENT_SECRET_ACCESS_KEY,
  },
});

const PROJECT_ID = process.env.PROJECT_ID;

function publishLog(log) {
  publisher.publish(`logs:${PROJECT_ID}`, JSON.stringify({ log }));
}

async function init() {
  console.log("Executing script.js");
  publishLog("Build Started");
  const outDirPath = path.join(__dirname, "output", "dist");

  const p = exec(`cd ${outDirPath} && npm install && npm run build`);

  p.stdout.on("data", async function (data) {
    console.log(data.toString()); // here data contains the logs when p command is running
    publishLog(`${data.toString()}`);
  });

  p.stdout.on("error", async function (data) {
    console.log("Error", data.toString()); // here data contains the logs when p command is running
    publishLog(`error: ${data.toString()}`);
  });

  p.on("close", async function () {
    console.log("Build Complete");
    publishLog("Build Complete");
    const distFolderPath = path.join(__dirname, "output");

    const distFolderContents = fs.readdirSync(distFolderPath, {
      recursive: true,
    }); // this will give an array

    for (const file of distFolderContents) {
      const filePath = path.join(distFolderPath, file);
      if (fs.lstatSync(filePath).isDirectory()) {
        // checking if filepath is directing towards a folder bcuz we can upload only files to S3
        continue;
      }
      //else
      //console.log("Uploading", filePath);
      publishLog(`Uploading ${file}`);
      const command = new PutObjectCommand({
        Bucket: "cloud-hosting-solution",
        Key: `__outputs/${PROJECT_ID}/${file}`,
        Body: fs.createReadStream(filePath),
        ContentType: mime.lookup(filePath),
      });

      await s3Client.send(command);
      console.log("uploaded", filePath);
      publishLog(`Uploaded ${file}`);
    }
    publishLog("Done");
    console.log("Done....");
  });
}

init();
