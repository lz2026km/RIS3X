import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { CallQueueModule } from "../queue/queue.module";
import { KioskController } from "./kiosk.controller";
import { KioskService } from "./kiosk.service";

@Module({
  imports: [PrismaModule, CallQueueModule],
  controllers: [KioskController],
  providers: [KioskService],
})
export class KioskModule {}
