import multer from "multer";
import path from "path";
import {config } from "../../../config.js";
import fs from "fs";
import { getUserId } from "./auth.js";
const appDir = path.dirname(path.dirname(import.meta.dirname))
const uploadDir = path.join(appDir, config.api_static_dir, config.api_img_dir);

const uploadToServerDest = (userId: string) => {
    const userUploadDir = path.join(uploadDir, userId);
        if(!fs.existsSync(userUploadDir)){
            fs.mkdirSync(userUploadDir, { recursive: true });
        }
    return userUploadDir;
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const userId = getUserId(req.res!);
        cb(null, uploadToServerDest(userId));
    },
    filename: (req, file, cb) => {
        const userId = getUserId(req.res!);
        cb(null, `${new Date().getTime()}-${file.originalname}`);
    }
});

const memoryStorage = multer.memoryStorage();

const upload = multer({ storage });
const bufferUpload = multer({ storage: memoryStorage });
export default upload;
export {  bufferUpload };