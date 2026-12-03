import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { account, session } from "@/db/schema";
import { AdminError, changePasswordSchema, createAdmin, newPasswordSchema, setAdminPassword } from "@/lib/admins";
import { auth } from "@/lib/auth";
import type { EmailMessage } from "@/lib/email";
import { buildPasswordResetEmail } from "@/lib/password-reset-email";

// Fora de uma requisição do Next não há cookies; o plugin nextCookies do Better Auth só precisa que existam.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

const sent: EmailMessage[] = [];
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async (m: EmailMessage) => {
    sent.push(m);
  }),
}));

beforeEach(() => {
  sent.length = 0;
});

let seq = 0;
async function newAdmin(password = "senha-antiga-123") {
  seq += 1;
  const user = await createAdmin({ name: `Admin ${seq}`, email: `admin${seq}@example.com`, password });
  return { user, password };
}

async function passwordMatches(userId: string, password: string): Promise<boolean> {
  const [acc] = await db.select().from(account).where(eq(account.userId, userId));
  const ctx = await auth().$context;
  return ctx.password.verify({ hash: acc.password!, password });
}

async function openSession(userId: string) {
  const ctx = await auth().$context;
  await ctx.internalAdapter.createSession(userId);
}

const sessionsOf = async (userId: string) => db.select().from(session).where(eq(session.userId, userId));

describe("validação", () => {
  it("senha nova: mínimo de 10 caracteres e confirmação igual", () => {
    expect(newPasswordSchema.safeParse({ password: "curta", confirm: "curta" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: "senha-longa-1", confirm: "outra-senha-1" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: "senha-longa-1", confirm: "senha-longa-1" }).success).toBe(true);
  });

  it("troca: exige a atual e uma senha diferente dela", () => {
    const same = changePasswordSchema.safeParse({ currentPassword: "senha-longa-1", password: "senha-longa-1", confirm: "senha-longa-1" });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0].message).toMatch(/diferente da atual/);
    expect(
      changePasswordSchema.safeParse({ currentPassword: "a", password: "senha-nova-123", confirm: "senha-nova-123" }).success,
    ).toBe(true);
  });
});

describe("admin redefine a senha de outro", () => {
  it("troca a senha e encerra as sessões da conta", async () => {
    const me = await newAdmin();
    const other = await newAdmin();
    await openSession(other.user.id);
    await openSession(other.user.id);
    expect(await sessionsOf(other.user.id)).toHaveLength(2);

    await setAdminPassword(other.user.id, "senha-nova-456", me.user.id);

    expect(await passwordMatches(other.user.id, "senha-nova-456")).toBe(true);
    expect(await passwordMatches(other.user.id, other.password)).toBe(false);
    expect(await sessionsOf(other.user.id)).toHaveLength(0);
  });

  it("não redefine a própria senha por aqui nem conta inexistente", async () => {
    const me = await newAdmin();
    await expect(setAdminPassword(me.user.id, "senha-nova-456", me.user.id)).rejects.toThrow(AdminError);
    await expect(setAdminPassword("nao-existe", "senha-nova-456", me.user.id)).rejects.toThrow(/não encontrado/);
  });
});

describe("esqueci minha senha", () => {
  async function requestLink(email: string): Promise<string | null> {
    await auth().api.requestPasswordReset({ body: { email } });
    const message = sent.at(-1);
    const match = message?.text.match(/token=([^\s&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  it("envia o link para /admin/redefinir-senha e o token troca a senha uma única vez", async () => {
    const admin = await newAdmin();
    await openSession(admin.user.id);

    const token = await requestLink(admin.user.email);
    expect(token).toBeTruthy();
    expect(sent[0].to).toBe(admin.user.email);
    expect(sent[0].text).toContain("http://localhost:3000/admin/redefinir-senha?token=");

    await auth().api.resetPassword({ body: { newPassword: "senha-redefinida-1", token: token! } });
    expect(await passwordMatches(admin.user.id, "senha-redefinida-1")).toBe(true);
    // revokeSessionsOnPasswordReset: quem estava logado (talvez um invasor) sai.
    expect(await sessionsOf(admin.user.id)).toHaveLength(0);

    // O mesmo link não vale de novo.
    await expect(auth().api.resetPassword({ body: { newPassword: "outra-senha-123", token: token! } })).rejects.toMatchObject({
      body: { code: "INVALID_TOKEN" },
    });
  });

  it("e-mail desconhecido: responde igual e não envia nada", async () => {
    const res = await auth().api.requestPasswordReset({ body: { email: "ninguem@example.com" } });
    expect(res.status).toBe(true);
    expect(sent).toHaveLength(0);
  });

  it("recusa senha curta mesmo com token válido", async () => {
    const admin = await newAdmin();
    const token = await requestLink(admin.user.email);
    await expect(auth().api.resetPassword({ body: { newPassword: "curta", token: token! } })).rejects.toMatchObject({
      body: { code: "PASSWORD_TOO_SHORT" },
    });
  });

  it("o e-mail escapa o nome no HTML", () => {
    const email = buildPasswordResetEmail("<script>", "https://x/admin/redefinir-senha?token=a", 60);
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.text).toContain("vale por 60 minutos");
  });
});
