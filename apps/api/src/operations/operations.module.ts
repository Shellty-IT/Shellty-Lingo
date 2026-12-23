import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { OperationsController } from "./operations.controller";
import { OperationsService } from "./operations.service";
import { LearningPushService } from "./learning-push.service";

@Module({
  imports: [AuthModule],
  controllers: [OperationsController],
  providers: [OperationsService, LearningPushService],
})
export class OperationsModule {}
