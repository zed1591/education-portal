package store

import (
	"testing"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func TestFaydaOTPAndCostSharingBilling(t *testing.T) {
	mem, err := NewMemoryStore("admin", "admin@mudayhub.et", "Portal Admin", "AdminPass2026!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}

	// Create student + user for billing and Fayda OTP checks
	studentUser := domain.User{
		ID:        "user-stu-1",
		Username:  "student.fayda",
		FullName:  "Abebe Bikila",
		Email:     "abebe@mudayhub.et",
		Role:      domain.RoleStudent,
		StudentID: "TNU-ST-9001",
		Status:    "Active",
	}
	mem.usersByID[studentUser.ID] = studentUser
	mem.students[studentUser.StudentID] = domain.StudentProfile{
		StudentID:     studentUser.StudentID,
		FullName:      studentUser.FullName,
		AdmissionType: "Regular undergraduate",
		Department:    "Software Engineering",
	}

	// 1. Fayda OTP flow: invalid national ID rejected, valid sends OTP, wrong OTP fails, right OTP verifies
	if _, _, err := mem.SendFaydaOTP(studentUser.ID, "x", "sms", ""); err == nil {
		t.Fatalf("expected error for invalid Fayda ID")
	}

	sendResp, plainOTP, err := mem.SendFaydaOTP(studentUser.ID, "FAYDA-998877", "sms", "+251911223344")
	if err != nil {
		t.Fatalf("SendFaydaOTP failed: %v", err)
	}
	if len(plainOTP) != 6 || sendResp.NationalID != "FAYDA-998877" {
		t.Fatalf("unexpected OTP response: %+v", sendResp)
	}

	if _, err := mem.VerifyFaydaOTP(studentUser.ID, "FAYDA-998877", "000000"); err == nil && plainOTP != "000000" {
		t.Fatalf("expected wrong OTP to fail")
	}

	status, err := mem.VerifyFaydaOTP(studentUser.ID, "FAYDA-998877", plainOTP)
	if err != nil || !status.Verified {
		t.Fatalf("VerifyFaydaOTP failed: %+v err=%v", status, err)
	}

	// 2. Cost-sharing & Scholarship math + Payment ON/OFF toggle
	admin := domain.User{Username: "finance", FullName: "Finance Officer", Role: domain.RoleFinanceOfficer}
	updatedSettings, err := mem.UpdateFinanceSettings(admin, domain.FinanceSettings{
		PaymentsEnabled:       false,
		RatePerCredit:         400,
		RegistrationFee:       500,
		TechFee:               250,
		DefaultCostSharingPct: 100,
	})
	if err != nil || updatedSettings.PaymentsEnabled {
		t.Fatalf("UpdateFinanceSettings failed: %+v err=%v", updatedSettings, err)
	}

	// Student cannot pay while payments are paused
	if _, err := mem.RecordPayment(studentUser, domain.RecordPaymentRequest{
		StudentID: studentUser.StudentID,
		Amount:    500,
		Method:    "Telebirr",
	}); err == nil {
		t.Fatalf("expected error when student submits payment while paused")
	}

	// Turn payments back ON and test Cost-Sharing (100% of tuition)
	_, err = mem.UpdateFinanceSettings(admin, domain.FinanceSettings{
		PaymentsEnabled:       true,
		RatePerCredit:         400,
		RegistrationFee:       500,
		TechFee:               250,
		DefaultCostSharingPct: 100,
	})
	if err != nil {
		t.Fatalf("UpdateFinanceSettings re-enable failed: %v", err)
	}

	stmt, err := mem.UpdateStudentBillingPlan(admin, studentUser.StudentID, domain.StudentBillingPlanRequest{
		FundingType:    "Cost-Sharing",
		CostSharingPct: 100,
	})
	if err != nil {
		t.Fatalf("UpdateStudentBillingPlan failed: %v", err)
	}
	if stmt.CostSharingCovered != stmt.TuitionFee || stmt.NetPayable != 750 {
		t.Fatalf("unexpected cost-sharing breakdown: %+v", stmt)
	}

	// Student submits payment -> must remain Pending Verification (not Completed!)
	tx, err := mem.RecordPayment(studentUser, domain.RecordPaymentRequest{
		StudentID: studentUser.StudentID,
		Amount:    750,
		Method:    "Telebirr",
	})
	if err != nil {
		t.Fatalf("student RecordPayment failed: %v", err)
	}
	if tx.Status != "Pending Verification" {
		t.Fatalf("expected Pending Verification for student submission, got %q", tx.Status)
	}

	// Finance verifies pending payment -> Completed + balance becomes 0
	verifiedTx, err := mem.VerifyPaymentTransaction(admin, tx.ID)
	if err != nil || verifiedTx.Status != "Completed" {
		t.Fatalf("VerifyPaymentTransaction failed: %+v err=%v", verifiedTx, err)
	}
	finalStmt, _ := mem.TuitionStatement(studentUser.StudentID)
	if finalStmt.CurrentBalance != 0 || finalStmt.Status != "Cleared" {
		t.Fatalf("expected Cleared 0 balance after verification, got %+v", finalStmt)
	}

	// 3. CSV formula sanitization
	if got := sanitizeCSVCell("=CMD|'/C calc'!A0"); got != "'=CMD|'/C calc'!A0" {
		t.Fatalf("expected formula cell to be escaped, got %q", got)
	}
}

func TestMultiOfficeClearanceBlocksAndUnblocksGraduation(t *testing.T) {
	mem, err := NewMemoryStore("admin", "admin@mudayhub.et", "Portal Admin", "AdminPass2026!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}

	deptHead := domain.User{ID: "dept-1", FullName: "Software Dept Head", Role: domain.RoleDepartmentHead, Department: "Software Engineering"}
	recordsOfficer := domain.User{ID: "rec-1", FullName: "Records Officer", Role: domain.RoleRecordsOfficer}

	// Finance clears TNU-ST-1206 (Department and Library start Cleared)
	if _, err := mem.ApproveFinance("TNU-ST-1206"); err != nil {
		t.Fatalf("ApproveFinance failed: %v", err)
	}

	// Department Head places hold -> student must lose graduation eligibility
	holdItem, err := mem.SetOfficeClearance(deptHead, "TNU-ST-1206", "Department", false, "Lab equipment return pending")
	if err != nil || holdItem.Status == "Cleared" {
		t.Fatalf("SetOfficeClearance hold failed: %+v err=%v", holdItem, err)
	}
	if _, err := mem.ApproveGraduation("TNU-ST-1206"); err == nil {
		t.Fatal("expected ApproveGraduation to fail while Department hold is active")
	}

	// Department Head cannot modify Library clearance
	if _, err := mem.SetOfficeClearance(deptHead, "TNU-ST-1206", "Library", false, "Book hold"); err == nil {
		t.Fatal("expected Department Head to be rejected for Library clearance")
	}

	// Clearing Department hold restores graduation eligibility
	clearedItem, err := mem.SetOfficeClearance(recordsOfficer, "TNU-ST-1206", "Department", true, "")
	if err != nil || clearedItem.Status != "Cleared" {
		t.Fatalf("SetOfficeClearance clear failed: %+v err=%v", clearedItem, err)
	}
	grad, err := mem.ApproveGraduation("TNU-ST-1206")
	if err != nil || grad.Status != "Approved" {
		t.Fatalf("expected ApproveGraduation to succeed once all offices cleared, got %+v err=%v", grad, err)
	}
}
