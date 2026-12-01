create table private.chat_attachment_document_links (
  attachment_id uuid primary key references public.message_attachments(id) on delete restrict,
  document_file_id uuid not null unique references public.document_files(id) on delete restrict
);
revoke all on table private.chat_attachment_document_links from public, anon, authenticated;

create function public.staff_case_unlinked_attachments(p_case_id uuid)
returns table(id uuid, original_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.staff_mfa_passed() or not private.can_edit_legal_case(p_case_id) then raise exception 'Not authorized'; end if;
  return query
    select attachment.id, attachment.original_name, attachment.created_at
    from public.message_attachments attachment
    join public.messages message on message.id=attachment.message_id
    join public.cases track on track.id=message.case_id
    join public.clients client on client.id=track.client_id and client.user_id=message.sender_user_id
    where track.id=p_case_id and track.status='open' and not track.is_suspended
      and not exists (select 1 from private.chat_attachment_document_links link where link.attachment_id=attachment.id)
    order by attachment.created_at,attachment.id limit 50;
end;
$$;

create function public.staff_link_chat_attachment(p_case_id uuid, p_attachment_id uuid, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare attachment public.message_attachments%rowtype; sender uuid; result uuid; version integer;
  prior_request uuid;
begin
  if not private.staff_mfa_passed() or not private.lock_legal_case_editor(p_case_id) then raise exception 'Not authorized'; end if;
  perform 1 from public.cases where id=p_case_id for share;
  if not found or p_attachment_id is null or p_request_id is null then raise exception 'Attachment is unavailable'; end if;
  select source.* into attachment from public.message_attachments source
    join public.messages message on message.id=source.message_id
    join public.cases track on track.id=message.case_id
    join public.clients client on client.id=track.client_id and client.user_id=message.sender_user_id
    where source.id=p_attachment_id and track.id=p_case_id;
  if not found then raise exception 'Attachment is unavailable'; end if;
  select sender_user_id into strict sender from public.messages where id=attachment.message_id;
  perform pg_advisory_xact_lock(hashtextextended(attachment.storage_path, 0));
  select link.document_file_id, file.request_id into result,prior_request
    from private.chat_attachment_document_links link join public.document_files file on file.id=link.document_file_id
    where link.attachment_id=p_attachment_id;
  if found then
    if prior_request=p_request_id then return result; end if;
    raise exception 'Attachment already linked';
  end if;
  perform 1 from public.cases where id=p_case_id and status='open' and not is_suspended;
  if not found then raise exception 'Case is not active'; end if;
  perform 1 from public.document_requests where id=p_request_id and case_id=p_case_id and status='active' for update;
  if not found or private.document_request_current_state(p_request_id) not in ('missing','returned','incomplete')
    or exists (select 1 from public.upload_sessions where request_id=p_request_id and status='pending' and expires_at>clock_timestamp())
    then raise exception 'Document request is already being processed'; end if;
  if not exists (select 1 from storage.objects obj where obj.bucket_id='modernsecure-files'
    and obj.name=attachment.storage_path and obj.metadata->>'size'=attachment.size_bytes::text
    and obj.metadata->>'mimetype'=attachment.detected_mime_type)
    then raise exception 'Attachment file is unavailable'; end if;

  select coalesce(max(version_no),0)+1 into version from public.document_files where request_id=p_request_id;
  insert into public.document_files(request_id,version_no,file_position,storage_path,original_name,
    detected_mime_type,size_bytes,content_sha256,status,uploaded_by)
  values(p_request_id,version,1,attachment.storage_path,attachment.original_name,
    attachment.detected_mime_type,attachment.size_bytes,attachment.content_sha256,'under_review',sender)
  returning id into result;
  insert into private.chat_attachment_document_links(attachment_id,document_file_id) values(p_attachment_id,result);
  insert into public.audit_events(actor_user_id,case_id,entity_type,entity_id,action,after_data)
    values(auth.uid(),p_case_id,'document_file',result,'chat_attachment_linked',
      jsonb_build_object('attachment_id',p_attachment_id,'request_id',p_request_id,'version',version));
  return result;
end;
$$;

revoke all on function public.staff_case_unlinked_attachments(uuid), public.staff_link_chat_attachment(uuid,uuid,uuid) from public,anon;
grant execute on function public.staff_case_unlinked_attachments(uuid), public.staff_link_chat_attachment(uuid,uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
