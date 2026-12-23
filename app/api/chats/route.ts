import { deleteChat, loadChat, parseMessages, saveChat } from "@/lib/server/chats";
import { cleanCourseName } from "@/lib/server/courses";
import { fail, handleError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const course = cleanCourseName(new URL(request.url).searchParams.get("course"));
  if (!course) return fail("The request was not valid.", 400);
  try {
    return Response.json({ messages: await loadChat(course) });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const course = cleanCourseName(body?.course);
  const messages = parseMessages(body?.messages);
  if (!course || !messages) return fail("The chat data was not valid.", 400);
  try {
    await saveChat(course, messages);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request) {
  const course = cleanCourseName(new URL(request.url).searchParams.get("course"));
  if (!course) return fail("The request was not valid.", 400);
  try {
    await deleteChat(course);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
