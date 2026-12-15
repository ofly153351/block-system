import { NextRequest } from "next/server";
import { registerSchema } from "../../../../features/auth/schemas";
import { authContent } from "../../../../features/auth/content";
import { getAuthService } from "../../../../lib/auth/runtime";
import { AuthError } from "../../../../lib/auth/auth-service";
import { jsonError, jsonResponse, rateLimitResponse, readJsonBody, sameOriginError, zodFields } from "../../../../lib/auth/route-utils";

export async function POST(request: NextRequest) {
  const originError = sameOriginError(request);
  if (originError) return originError;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = registerSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  const limited = rateLimitResponse(request, "register");
  if (limited) return limited;

  try {
    const user = await getAuthService().register(parsed.data);
    return jsonResponse({ user }, 201);
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, "REGISTRATION_FAILED", authContent.apiErrors.registrationFailed);
  }
}
