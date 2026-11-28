import multer from "multer";

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      const error = new Error(
        "Only JPG, PNG and WEBP images are supported."
      );

      error.status = 400;

      return callback(error);
    }

    callback(null, true);
  },
});

export const uploadPrescription = upload.single("prescription");

export const validatePrescriptionImage = (req, res, next) => {
  // Image is optional because the user can also send text messages.
  if (!req.file) {
    return next();
  }

  const { buffer, mimetype } = req.file;

  let isValid = false;

  if (mimetype === "image/jpeg") {
    isValid =
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
  }

  if (mimetype === "image/png") {
    isValid = buffer
      .subarray(0, 8)
      .equals(
        Buffer.from([
          137, 80, 78, 71, 13, 10, 26, 10,
        ])
      );
  }

  if (mimetype === "image/webp") {
    isValid =
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP";
  }

  if (!isValid) {
    return res.status(400).json({
      message: "Invalid image file. Please upload a valid prescription image.",
    });
  }

  next();
};