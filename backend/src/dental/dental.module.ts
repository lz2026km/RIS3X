import { Module } from "@nestjs/common";
import { DentalController } from "./dental.controller";
import { DentalImagingController } from "./dental-imaging.controller";
import { DentalService } from "./dental.service";
import { DentalImagingService } from "./dental-imaging.service";
import { FollowUpModule } from "../modules/followup/followup.module";

@Module({
  imports: [FollowUpModule],
  controllers: [DentalController, DentalImagingController],
  providers: [DentalService, DentalImagingService],
  exports: [DentalService, DentalImagingService],
})
export class DentalModule {}
