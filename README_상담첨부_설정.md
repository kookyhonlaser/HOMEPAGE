# 상담 첨부 기능 설정

이 브랜치의 사진·도면 첨부는 Supabase 설정을 적용한 뒤 사용할 수 있습니다. 설정 전에도 기존 텍스트 상담은 접수할 수 있습니다.

1. Supabase SQL Editor에서 `supabase_inquiry_attachments.sql`을 실행합니다.
2. Supabase CLI로 프로젝트 `kzbchskpscdyzwqqcqhk`에 연결하고 `inquiry-attachment` Edge Function을 배포합니다.
3. 관리자 계정이 `admin.html`의 ADMIN_ID와 같아야 합니다. 다른 계정을 쓰면 Edge Function의 `INQUIRY_ADMIN_ID` 환경 변수를 해당 사용자 ID로 설정합니다.

프로젝트 루트에서 사용하는 명령 예시는 다음과 같습니다.

```powershell
supabase link --project-ref kzbchskpscdyzwqqcqhk
supabase functions deploy inquiry-attachment
```

함수는 JPG, PNG, PDF 파일 한 개를 최대 5MB까지 받습니다. 접수번호와 확인용 비밀번호를 확인한 뒤 비공개 Storage에 저장합니다. 관리자는 문의 상세에서 60초 동안 유효한 다운로드 주소를 발급받습니다. 서비스 역할 키는 Edge Function 환경 변수로만 사용합니다.

첨부 업로드가 실패하면 고객 화면에 접수 완료와 첨부 재시도 버튼이 표시됩니다. 문의 삭제 시 Storage 파일과 첨부 메타데이터는 별도로 정리해야 합니다.
