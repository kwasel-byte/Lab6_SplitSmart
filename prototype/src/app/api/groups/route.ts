import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseAmount, splitEqually } from "@/lib/splitsmart";

const invalid = (error: string, status = 400) => NextResponse.json({ error }, { status });

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

export async function GET() {
  try {
    const groups = await prisma.group.findMany({
      orderBy: { id: "asc" },
      include: {
        members: { orderBy: { id: "asc" } },
        expenses: { orderBy: { id: "desc" }, include: { shares: { orderBy: { memberId: "asc" } } } },
      },
    });
    return NextResponse.json(groups, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load groups", error);
    return invalid("Could not load groups. Try again.", 500);
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return invalid("Enter valid form data.");

  try {
    if (body.action === "group") {
      const name = cleanText(body.name, 80);
      if (!name) return invalid("Enter a group name of 1–80 characters.");
      return NextResponse.json(await prisma.group.create({ data: { name } }), { status: 201 });
    }

    if (body.action !== "member" && body.action !== "expense") return invalid("Choose a valid action.");
    const { groupId } = body;
    if (!isId(groupId)) return invalid("Choose a valid group.");

    const group = await prisma.group.findUnique({ where: { id: groupId }, include: { members: true } });
    if (!group) return invalid("Group not found.", 404);

    if (body.action === "member") {
      const name = cleanText(body.name, 80);
      if (!name) return invalid("Enter a member name of 1–80 characters.");
      return NextResponse.json(await prisma.member.create({ data: { name, groupId } }), { status: 201 });
    }

    const description = cleanText(body.description, 160);
    if (!description) return invalid("Enter an expense description of 1–160 characters.");
    const amountCents = parseAmount(body.amount);
    if (amountCents === null) return invalid("Enter an amount from $0.01 to $21,474,836.47 with up to two decimal places.");

    const { payerId, participantIds } = body;
    const memberIds = new Set(group.members.map(({ id }) => id));
    if (!isId(payerId) || !memberIds.has(payerId)) return invalid("Choose a payer who belongs to this group.");
    if (!Array.isArray(participantIds) || participantIds.length === 0 ||
        participantIds.length > memberIds.size || new Set(participantIds).size !== participantIds.length ||
        !participantIds.every((id) => isId(id) && memberIds.has(id))) {
      return invalid("Choose at least one participant from this group, without duplicates.");
    }

    const expense = await prisma.expense.create({
      data: {
        groupId, description, amountCents, payerId,
        shares: { create: splitEqually(amountCents, participantIds) },
      },
      include: { shares: { orderBy: { memberId: "asc" } } },
    });
    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    console.error("Could not save SplitSmart record", error);
    return invalid("Could not save your changes. Try again.", 500);
  }
}
