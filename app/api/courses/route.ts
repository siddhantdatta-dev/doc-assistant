import { deleteChat } from "@/lib/server/chats";
import { addCourse, cleanCourseName, listCourses, removeCourse, setLastCourse } from "@/lib/server/courses";
import { fail, handleError } from "@/lib/server/http";
import { deleteLecture, listLectures } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await listCourses());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = cleanCourseName(body?.name);
  if (!name) return fail("Enter a course name of up to 80 characters.", 400);
  try {
    return Response.json({ name: await addCourse(name) }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

/** Remembers which course was open, so a reload returns to it. */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const last = body?.last === null ? null : cleanCourseName(body?.last);
  if (body?.last !== null && !last) return fail("The request was not valid.", 400);
  try {
    await setLastCourse(last);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

/** Deletes a course together with its lectures and chat. */
export async function DELETE(request: Request) {
  const name = cleanCourseName(new URL(request.url).searchParams.get("name"));
  if (!name) return fail("The request was not valid.", 400);
  try {
    for (const lecture of await listLectures()) {
      if (lecture.course === name) await deleteLecture(lecture.id);
    }
    await deleteChat(name);
    await removeCourse(name);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
