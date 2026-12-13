import type { Response } from "express";

/**
 * Every successful API response uses this shape. Keeping it in one place
 * makes the contract obvious to the frontend.
 */
export function sendData<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ data });
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export function sendPage<T>(res: Response, data: T[], meta: PageMeta) {
  return res.status(200).json({ data, meta });
}
