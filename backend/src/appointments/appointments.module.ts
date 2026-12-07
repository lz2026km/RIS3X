/**
 * G005 放射RIS系统 v3.0.2 - 检查预约管理
 * 提供 4 个端点:list / create / update / cancel
 */
import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationChannelModule } from "../modules/notification-channel/notification-channel.module";
import { AppointmentsController } from "./appointments.controller";
import { AppointmentsService } from "./appointments.service";
import { ExamOrdersController } from "./exam-orders.controller";
import { ExamOrdersService } from "./exam-orders.service";

@Module({
  imports: [PrismaModule, NotificationChannelModule],
  controllers: [AppointmentsController, ExamOrdersController],
  providers: [AppointmentsService, ExamOrdersService],
  exports: [AppointmentsService, ExamOrdersService],
})
export class AppointmentsModule {}
