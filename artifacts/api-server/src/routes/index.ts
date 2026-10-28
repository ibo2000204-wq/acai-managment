import { Router, type IRouter } from "express";
import healthRouter from "./health";
import acaiRouter from "./acai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(acaiRouter);

export default router;
