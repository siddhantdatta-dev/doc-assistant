import { fail, handleError } from "@/lib/server/http";
import { EMBED_MODEL } from "@/lib/server/ollama";
import { ConflictError, listLectures, saveLecture } from "@/lib/server/store";
import { isPassage } from "@/lib/search";

export const dynamic = "force-dynamic";

const MAX_PASSAGES_PER_LECTURE = 3000;

function isVectors(value: unknown, count: number): value is number[][] {
  if (!Array.isArray(value) || value.length !== count) return false;
  const size = Array.isArray(value[0]) ? value[0].length : 0;
  return (
    size >= 8 &&
    size <= 4096 &&
    value.every(
      (v) =>
        Array.isArray(v) &&
        v.length === size &&
        v.every((n) => typeof n === "number" && Number.isFinite(n)),
    )
  );
}

export async function GET() {
  try {
    const lectures = await listLectures();
    return Response.json({
      lectures: lectures.map(({ id, course, title, addedAt }) => ({
        id,
        course,
        title,
        addedAt,
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const course = typeof body?.course === "string" ? body.course.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const passages: unknown = body?.passages;

  if (
    !course ||
    course.length > 80 ||
    !title ||
    title.length > 200 ||
    !Array.isArray(passages) ||
    passages.length === 0 ||
    !passages.every(isPassage) ||
    !isVectors(body?.vectors, passages.length)
  ) {
    return fail("The lecture data was not valid.", 400);
  }
  if (passages.length > MAX_PASSAGES_PER_LECTURE) {
    return fail("This file is too long to index. Split it into smaller files.", 413);
  }

  try {
    const lecture = await saveLecture({
      course,
      title,
      model: EMBED_MODEL,
      passages,
      vectors: body.vectors,
    });
    return Response.json({ lecture }, { status: 201 });
  } catch (error) {
    if (error instanceof ConflictError) return fail(error.message, 409);
    return handleError(error);
  }
}
