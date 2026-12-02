/*
 * Generate protected, print-ready product QR files locally without an external service.
 * The QR contains a permanent public URL, never customer information or admin credentials.
 */
import express from "express";
import QRCode from "qrcode";
import { requireAdmin } from "../admin/accounts";
import { readPublicContent } from "../admin/content-store";
import { productUrl } from "../data/productLinks";
import { productRequestOrigin } from "./product-pages";
import { rateLimit } from "./security";

export const productQrRouter = express.Router();
productQrRouter.use(requireAdmin, rateLimit(90, 60000));
productQrRouter.get(
  ["/:id/qr", "/:id/qr.svg", "/:id/qr.png"],
  async (req, res, next) => {
    try {
      const product = readPublicContent().products.find(
        (item) => item.id === req.params.id,
      );
      if (!product)
        return res.status(404).json({
          error:
            "Save this product to the website before creating its QR code.",
        });
      const url = productUrl(product.id, productRequestOrigin(req));
      res.setHeader("Cache-Control", "no-store");
      if (req.path.endsWith("/qr"))
        return res.json({
          productId: product.id,
          name: product.name,
          url,
          configuredPublicUrl: Boolean(process.env.PUBLIC_SITE_URL?.trim()),
        });
      const format = req.path.endsWith(".svg") ? "svg" : "png";
      const filename =
        "areva-" + product.id.replace(/[^a-z0-9_-]/gi, "-") + "-qr." + format;
      res.setHeader(
        "Content-Disposition",
        (req.query.download === "1" ? "attachment" : "inline") +
          '; filename="' +
          filename +
          '"',
      );
      const options = {
        errorCorrectionLevel: "M" as const,
        margin: 4,
        color: { dark: "#000000", light: "#ffffff" },
      };
      if (format === "svg") {
        const svg = await QRCode.toString(url, {
          ...options,
          type: "svg",
          width: 512,
        });
        res.type("image/svg+xml").send(svg);
      } else {
        const png = await QRCode.toBuffer(url, {
          ...options,
          type: "png",
          width: 1024,
        });
        res.type("png").send(png);
      }
    } catch (error) {
      next(error);
    }
  },
);
