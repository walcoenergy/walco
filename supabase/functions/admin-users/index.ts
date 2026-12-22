import { createClient } from 'npm:@supabase/supabase-js@2';

type UserRole = 'admin' | 'operador' | 'cliente';

interface ModuleGrantInput {
  moduleSlug: string;
  canView: boolean;
  canEdit: boolean;
}

const DEFAULT_ALLOWED_ORIGINS =
  'https://walco.com.br,https://www.walco.com.br,http://localhost:5173,http://127.0.0.1:4173,http://127.0.0.1:5173';

function getCorsHeaders(req: Request): Record<string, string> {
  const allowedList = (Deno.env.get('ALLOWED_ORIGINS') ?? DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('Origin')?.trim() ?? '';
  const allowOrigin =
    requestOrigin && allowedList.includes(requestOrigin)
      ? requestOrigin
      : allowedList[0] ?? 'https://walco.com.br';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const ALLOWED_REDIRECT_ORIGINS = new Set([
  'https://walco.com.br',
  'https://www.walco.com.br',
]);

function sanitizeRedirectTo(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (ALLOWED_REDIRECT_ORIGINS.has(parsed.origin)) {
      return parsed.toString();
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  try {

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Variáveis de ambiente do Supabase não configuradas na função.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Token de autenticação ausente.' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user: caller },
    error: callerError,
  } = await userClient.auth.getUser();

  if (callerError || !caller) {
    return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: callerProfile, error: profileErr } = await adminClient
    .from('user_profiles')
    .select('id, role, is_active')
    .eq('id', caller.id)
    .single();

  if (profileErr || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
    return jsonResponse({ error: 'Apenas administradores ativos podem executar esta ação.' }, 403);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Corpo JSON inválido.' }, 400);
  }

  const action = String(body.action ?? '');

  if (action === 'create_user') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const fullName = String(body.fullName ?? '').trim();
    const phone = String(body.phone ?? '').trim() || null;
    const role = (body.role ?? 'cliente') as UserRole;
    const credentialMode = body.credentialMode === 'password' ? 'password' : 'invite';
    const tempPassword = String(body.tempPassword ?? '');
    const redirectTo = sanitizeRedirectTo(body.redirectTo);
    const moduleGrants: ModuleGrantInput[] = Array.isArray(body.moduleGrants)
      ? body.moduleGrants
      : [];

    if (!email || !fullName) {
      return jsonResponse({ error: 'Informe nome completo e e-mail válido.' }, 400);
    }

    if (!['admin', 'operador', 'cliente'].includes(role)) {
      return jsonResponse({ error: 'Papel inválido.' }, 400);
    }

    let createdUserId = '';
    let mustChangePassword = false;

    if (credentialMode === 'password') {
      if (tempPassword.length < 8) {
        return jsonResponse({ error: 'A senha temporária deve ter pelo menos 8 caracteres.' }, 400);
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      });

      if (createErr || !created.user) {
        return jsonResponse(
          { error: createErr?.message ?? 'Não foi possível criar a conta no Auth.' },
          400
        );
      }
      createdUserId = created.user.id;
      mustChangePassword = true;
    } else {
      const { data: invited, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(
        email,
        {
          data: { full_name: fullName, role },
          redirectTo,
        }
      );

      if (inviteErr || !invited.user) {
        return jsonResponse(
          { error: inviteErr?.message ?? 'Não foi possível enviar o convite por e-mail.' },
          400
        );
      }
      createdUserId = invited.user.id;
      mustChangePassword = true;
    }

    const { error: upsertErr } = await adminClient.from('user_profiles').upsert(
      {
        id: createdUserId,
        email,
        full_name: fullName,
        phone,
        role,
        is_active: true,
        must_change_password: mustChangePassword,
      },
      { onConflict: 'id' }
    );

    if (upsertErr) {
      console.error('[admin-users] upsert profile error:', upsertErr);
      return jsonResponse({ error: 'Erro interno ao salvar perfil do usuário.' }, 500);
    }

    const validGrants = moduleGrants
      .filter((g) => g && typeof g.moduleSlug === 'string' && g.canView)
      .map((g) => ({
        user_id: createdUserId,
        module_slug: g.moduleSlug,
        can_view: true,
        can_edit: Boolean(g.canEdit),
        granted_by: caller.id,
      }));

    if (validGrants.length > 0) {
      await adminClient
        .from('user_module_access')
        .upsert(validGrants, { onConflict: 'user_id,module_slug' });
    }

    await adminClient.from('access_audit_logs').insert({
      actor_id: caller.id,
      target_user_id: createdUserId,
      action: 'user_created',
      details: {
        email,
        role,
        credentialMode,
        modules: validGrants.map((g) => g.module_slug),
      },
    });

    return jsonResponse({ ok: true, userId: createdUserId });
  }

  if (action === 'update_user') {
    const targetUserId = String(body.userId ?? '').trim();
    const fullName = String(body.fullName ?? '').trim();
    const phone = String(body.phone ?? '').trim() || null;
    const role = (body.role ?? 'cliente') as UserRole;
    const isActive = Boolean(body.isActive);
    const moduleGrants: ModuleGrantInput[] = Array.isArray(body.moduleGrants)
      ? body.moduleGrants
      : [];

    if (!targetUserId || !fullName) {
      return jsonResponse({ error: 'Dados obrigatórios ausentes para atualização.' }, 400);
    }

    if (!['admin', 'operador', 'cliente'].includes(role)) {
      return jsonResponse({ error: 'Papel inválido.' }, 400);
    }

    if (targetUserId === caller.id && (!isActive || role !== 'admin')) {
      return jsonResponse(
        { error: 'Você não pode bloquear sua própria conta ou remover seu próprio papel de Admin.' },
        400
      );
    }

    const { error: updateProfileErr } = await adminClient
      .from('user_profiles')
      .update({
        full_name: fullName,
        phone,
        role,
        is_active: isActive,
      })
      .eq('id', targetUserId);

    if (updateProfileErr) {
      return jsonResponse({ error: updateProfileErr.message }, 400);
    }

    // Sincroniza bloqueio real na camada Auth (banimento longo ou liberação)
    await adminClient.auth.admin.updateUserById(targetUserId, {
      ban_duration: isActive ? 'none' : '876000h',
      user_metadata: { full_name: fullName, role },
    });

    await adminClient.from('user_module_access').delete().eq('user_id', targetUserId);

    const validGrants = moduleGrants
      .filter((g) => g && typeof g.moduleSlug === 'string' && g.canView)
      .map((g) => ({
        user_id: targetUserId,
        module_slug: g.moduleSlug,
        can_view: true,
        can_edit: Boolean(g.canEdit),
        granted_by: caller.id,
      }));

    if (validGrants.length > 0) {
      await adminClient.from('user_module_access').insert(validGrants);
    }

    await adminClient.from('access_audit_logs').insert({
      actor_id: caller.id,
      target_user_id: targetUserId,
      action: isActive ? 'user_updated' : 'user_deactivated',
      details: {
        role,
        isActive,
        modules: validGrants.map((g) => ({
          slug: g.module_slug,
          canEdit: g.can_edit,
        })),
      },
    });

    return jsonResponse({ ok: true });
  }

  if (action === 'send_password_reset') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const targetUserId = typeof body.userId === 'string' ? body.userId : null;
    const redirectTo = sanitizeRedirectTo(body.redirectTo);

    if (!email) {
      return jsonResponse({ error: 'E-mail inválido.' }, 400);
    }

    const { error: resetErr } = await userClient.auth.resetPasswordForEmail(email, { redirectTo });
    if (resetErr) {
      return jsonResponse({ error: resetErr.message }, 400);
    }

    await adminClient.from('access_audit_logs').insert({
      actor_id: caller.id,
      target_user_id: targetUserId,
      action: 'password_reset_sent',
      details: { email },
    });

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (err) {
    console.error('[admin-users] unexpected error:', err);
    return jsonResponse({ error: 'Erro interno ao processar solicitação.' }, 500);
  }
});
