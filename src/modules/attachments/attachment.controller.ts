import path from "node:path";

import { getAttachmentForDownload } from "../../shared/attachments/attachment.service.js";
import { AppError } from "../../shared/errors/app-error.js";
import { asyncHandler } from "../../shared/http/async-handler.js";

export const downloadAttachment = asyncHandler(async (req, res) => {
  const attachmentId = Number(req.params.id);

  if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
    throw new AppError(
      400,
      "INVALID_ATTACHMENT_ID",
      "The attachment id is invalid.",
    );
  }

  const attachment = await getAttachmentForDownload(
    req.auth!.tenantId,
    attachmentId,
  );

  if (attachment.mimeType) {
    res.type(attachment.mimeType);
  }

  const filename = attachment.originalFilename?.replace(/"/g, "") ?? "file";
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);

  res.sendFile(path.resolve(attachment.path));
});
