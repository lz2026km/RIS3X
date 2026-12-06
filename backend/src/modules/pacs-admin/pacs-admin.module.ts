import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DicomDimseModule } from "../../dicom-dimse/dicom-dimse.module";
import { PacsAdminController } from "./pacs-admin.controller";
import { PacsAdminService } from "./pacs-admin.service";

@Module({
  imports: [ConfigModule, DicomDimseModule],
  controllers: [PacsAdminController],
  providers: [PacsAdminService],
})
export class PacsAdminModule {}
