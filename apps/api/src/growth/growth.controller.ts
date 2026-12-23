import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import type { TokenPayload } from "../auth/auth.service";
import { ConversationService } from "./conversation.service";
import { GrowthService } from "./growth.service";
import { AccessGuard, CurrentUser } from "../auth/security.guards";

@ApiTags("growth")
@Controller("growth")
@UseGuards(AccessGuard)
export class GrowthController {
  constructor(
    private readonly growth: GrowthService,
    private readonly conversations: ConversationService,
  ) {}

  @Get("today")
  today(
    @Query("language") language: string | undefined,
    @Query("locale") locale: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.growth.today(user.sub, language, locale);
  }

  @Get("progress")
  progress(
    @Query("language") language: string | undefined,
    @Query("locale") locale: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.growth.progress(user.sub, language, locale);
  }

  @Get("thai/path")
  thaiPath(
    @Query("locale") locale: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.growth.thaiPath(user.sub, locale);
  }

  @Patch("weekly-goal")
  weeklyGoal(
    @CurrentUser() user: TokenPayload,
    @Body() body: { language?: unknown; days?: unknown },
  ) {
    return this.growth.updateWeeklyGoal(user.sub, body.language, body.days);
  }

  @Patch("thai/transliteration")
  transliteration(
    @Body() body: { enabled?: boolean },
    @CurrentUser() user: TokenPayload,
  ) {
    if (typeof body.enabled !== "boolean")
      throw new BadRequestException({
        code: "INVALID_TRANSLITERATION_SETTING",
        message: "enabled must be a boolean.",
      });
    return this.growth.setTransliteration(user.sub, body.enabled);
  }

  @Get("conversations/scenarios")
  scenarios(
    @Query("language") language: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.listScenarios(user.sub, language);
  }

  @Post("conversations")
  startConversation(
    @Body()
    body: {
      language?: string;
      scenarioId?: string;
      correctionMode?: string;
      idempotencyKey?: string;
      lessonSessionId?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.startConversation(user.sub, body);
  }

  @Get("conversations/:id")
  conversation(@Param("id") id: string, @CurrentUser() user: TokenPayload) {
    return this.conversations.conversation(user.sub, id);
  }

  @Post("conversations/:id/messages")
  message(
    @Param("id") id: string,
    @Body() body: { text?: string; idempotencyKey?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.sendMessage(user.sub, id, body);
  }

  @Post("conversations/:id/voice")
  voiceMessage(
    @Param("id") id: string,
    @Body()
    body: {
      audioBase64?: string;
      mimeType?: string;
      idempotencyKey?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.sendVoiceMessage(user.sub, id, body);
  }

  @Post("conversations/:id/complete")
  complete(
    @Param("id") id: string,
    @CurrentUser() user: TokenPayload,
    @Body() body: { locale?: string } = {},
  ) {
    return this.conversations.completeConversation(user.sub, id, body.locale);
  }

  @Post("conversations/:id/corrections/:index/save")
  saveCorrection(
    @Param("id") id: string,
    @Param("index") index: string,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.saveConversationCorrection(user.sub, id, index);
  }

  @Post("conversations/:id/reports")
  report(
    @Param("id") id: string,
    @Body() body: { reason?: string; details?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.conversations.reportConversation(user.sub, id, body);
  }
}
