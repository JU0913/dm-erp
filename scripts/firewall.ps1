# 같은 네트워크의 다른 PC가 이 PC의 ERP와 데이터베이스에 접속하지 못하게 막는다.
# 관리자 권한이 필요하다. DM_ERP_firewall.bat을 더블클릭하면 이 파일이 실행된다.
# 되돌리기(관리자 PowerShell): Remove-NetFirewallRule -Name dm-erp-local-only
$ErrorActionPreference = 'Stop'
try {
  Get-NetFirewallRule -Name 'dm-erp-local-only' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -Name 'dm-erp-local-only' -DisplayName 'DM ERP - block other PCs' -Direction Inbound -Action Block -Profile Any -Protocol TCP -LocalPort @('3000', '8083', '54320-54329') | Out-Null
  $off = Get-NetFirewallProfile | Where-Object { $_.Enabled -eq 'False' }
  if ($off) {
    Write-Host ('[주의] 규칙은 만들었지만 윈도우 방화벽이 꺼져 있습니다: ' + ($off.Name -join ', ')) -ForegroundColor Yellow
  } else {
    Write-Host '완료: 이제 다른 PC에서는 ERP에 접속할 수 없습니다.' -ForegroundColor Green
  }
} catch {
  Write-Host ('[실패] ' + $_.Exception.Message) -ForegroundColor Red
}
Read-Host 'Enter를 누르면 닫힙니다'
