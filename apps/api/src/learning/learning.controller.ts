import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ThrottlerGuard } from "@nestjs/throttler";

import type { TokenPayload } from "../auth/auth.service";
import { AccessGuard, CurrentUser } from "../auth/security.guards";
import { DictionaryService } from "./dictionary.service";
import { ExerciseHintService } from "./exercise-hint.service";
import { AdvancedExamService } from "./advanced-exam.service";
import { LessonSessionService } from "./lesson-session.service";
import { PlacementService } from "./placement.service";
import { ReviewService } from "./review.service";
import { LessonAudioService } from "./lesson-audio.service";

@ApiTags("learning")
@Controller("learning")
@UseGuards(AccessGuard)
export class LearningController {
  constructor(
    private readonly placement: PlacementService,
    private readonly advancedExam: AdvancedExamService,
    private readonly lessons: LessonSessionService,
    private readonly hints: ExerciseHintService,
    private readonly dictionaries: DictionaryService,
    private readonly reviewQueue: ReviewService,
    private readonly lessonAudio: LessonAudioService,
  ) {}

  @Get("dashboard")
  dashboard(
    @Query("language") language: string | undefined,
    @Query("interfaceLocale") interfaceLocale: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.lessons.dashboard(user.sub, language, interfaceLocale);
  }

  @Post("placement/start")
  startPlacement(
    @Body()
    body: {
      language?: string;
      interfaceLocale?: string;
      idempotencyKey?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.placement.startPlacement(user.sub, body);
  }

  @Post("placement/:sessionId/submit")
  submitPlacement(
    @Param("sessionId") sessionId: string,
    @Body()
    body: {
      answers?: Array<{ questionId?: string; selectedOptionId?: string }>;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.placement.submitPlacement(user.sub, sessionId, body);
  }

  @Post("c1-exam/start")
  startC1Exam(
    @Body() body: { interfaceLocale?: string; idempotencyKey?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.advancedExam.start(user.sub, body);
  }

  @Post("c1-exam/:sessionId/submit")
  submitC1Exam(
    @Param("sessionId") sessionId: string,
    @Body()
    body: {
      answers?: Array<{ questionId?: string; selectedOptionId?: string }>;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.advancedExam.submit(user.sub, sessionId, body);
  }

  @Post("lessons/:courseSlug/:lessonSlug/start")
  startLesson(
    @Param("courseSlug") courseSlug: string,
    @Param("lessonSlug") lessonSlug: string,
    @Body()
    body: {
      idempotencyKey?: string;
      interfaceLocale?: string;
      moduleSlug?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.lessons.startLesson(user.sub, courseSlug, lessonSlug, body);
  }

  @Get("sessions/:sessionId/exercises/:exerciseId/audio")
  @Header("Cache-Control", "private, no-store")
  audio(
    @Param("sessionId") sessionId: string,
    @Param("exerciseId") exerciseId: string,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.lessonAudio.audio(user.sub, sessionId, exerciseId);
  }

  @Post("sessions/:sessionId/attempts")
  answer(
    @Param("sessionId") sessionId: string,
    @Body()
    body: {
      exerciseId?: string;
      answer?: unknown;
      idempotencyKey?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.lessons.answer(user.sub, sessionId, body);
  }

  @Post("sessions/:sessionId/exercises/:exerciseId/hint")
  @UseGuards(AccessGuard, ThrottlerGuard)
  exerciseHint(
    @Param("sessionId") sessionId: string,
    @Param("exerciseId") exerciseId: string,
    @Body() body: { learnerDraft?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.hints.exerciseHint(
      user.sub,
      sessionId,
      exerciseId,
      body.learnerDraft,
    );
  }

  @Post("sessions/:sessionId/complete")
  complete(
    @Param("sessionId") sessionId: string,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.lessons.completeLesson(user.sub, sessionId);
  }

  @Post("dictionary")
  dictionary(
    @Body()
    body: { exerciseId?: string; selection?: string; targetLocale?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.dictionaries.dictionary(user.sub, body);
  }

  @Post("dictionary/save")
  saveDictionary(
    @Body()
    body: {
      exerciseId?: string;
      selection?: string;
      targetLocale?: string;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.dictionaries.saveDictionaryResult(user.sub, body);
  }

  @Get("reviews")
  reviews(
    @Query("language") language: string | undefined,
    @Query("interfaceLocale") interfaceLocale: string | undefined,
    @CurrentUser() user: TokenPayload,
  ) {
    return this.reviewQueue.reviews(user.sub, language, interfaceLocale);
  }

  @Post("reviews/:itemId")
  review(
    @Param("itemId") itemId: string,
    @Body()
    body: {
      rating?: string;
      idempotencyKey?: string;
      expectedScheduleRevision?: number;
    },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.reviewQueue.review(user.sub, itemId, body);
  }

  @Post("reviews/:itemId/assess")
  @UseGuards(AccessGuard, ThrottlerGuard)
  assessReview(
    @Param("itemId") itemId: string,
    @Body()
    body: { answer?: string; language?: string; interfaceLocale?: string },
    @CurrentUser() user: TokenPayload,
  ) {
    return this.reviewQueue.assess(user.sub, itemId, body);
  }
}
