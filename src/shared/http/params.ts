import { AppError } from "../errors/app-error.js";

export function parseId(value: unknown, name = "id"): number {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, "INVALID_ID", `The ${name} is invalid.`);
  }

  return id;
}
