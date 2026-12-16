package store

import (
	"errors"
	"math"
	"strings"

	"trustnil-portal/services/api-gateway/internal/domain"
)

var allowedFundingTypes = map[string]struct{}{
	"Self-Sponsored":         {},
	"Cost-Sharing":           {},
	"Government Sponsorship": {},
	"Full Scholarship":       {},
	"Partial Scholarship":    {},
	"Fee Waiver":             {},
}

func sanitizeCSVCell(value string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return ""
	}
	switch trimmed[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + value
	}
	return value
}

func roundCurrency(amount float64) float64 {
	return math.Round(amount*100) / 100
}

func normalizeBillingPlan(plan domain.StudentBillingPlanRequest, defaultCostSharingPct float64) (domain.StudentBillingPlanRequest, error) {
	plan.FundingType = strings.TrimSpace(plan.FundingType)
	if plan.FundingType == "" {
		plan.FundingType = "Self-Sponsored"
	}
	if _, ok := allowedFundingTypes[plan.FundingType]; !ok {
		return domain.StudentBillingPlanRequest{}, errors.New("unsupported funding type")
	}
	if plan.CostSharingPct < 0 || plan.CostSharingPct > 100 || plan.ScholarshipPct < 0 || plan.ScholarshipPct > 100 {
		return domain.StudentBillingPlanRequest{}, errors.New("cost sharing and scholarship percentages must be between 0 and 100")
	}
	switch plan.FundingType {
	case "Cost-Sharing":
		if plan.CostSharingPct == 0 {
			if defaultCostSharingPct > 0 {
				plan.CostSharingPct = defaultCostSharingPct
			} else {
				plan.CostSharingPct = 100
			}
		}
	case "Government Sponsorship", "Fee Waiver", "Full Scholarship":
		if plan.ScholarshipPct == 0 && plan.CostSharingPct == 0 {
			plan.ScholarshipPct = 100
		}
	}
	plan.Notes = strings.TrimSpace(plan.Notes)
	return plan, nil
}

func buildTuitionStatement(
	studentID string,
	studentName string,
	department string,
	totalCredits int,
	settings domain.FinanceSettings,
	plan domain.StudentBillingPlanRequest,
	transactions []domain.PaymentTransaction,
) domain.TuitionStatement {
	if totalCredits <= 0 {
		totalCredits = 15
	}
	ratePerCredit := settings.RatePerCredit
	if ratePerCredit <= 0 {
		ratePerCredit = 350
	}
	tuitionFee := roundCurrency(float64(totalCredits) * ratePerCredit)
	registrationFee := roundCurrency(settings.RegistrationFee)
	techFee := roundCurrency(settings.TechFee)
	totalBilled := roundCurrency(tuitionFee + registrationFee + techFee)

	costSharingPct := plan.CostSharingPct
	if costSharingPct < 0 {
		costSharingPct = 0
	}
	if costSharingPct > 100 {
		costSharingPct = 100
	}
	scholarshipPct := plan.ScholarshipPct
	if scholarshipPct < 0 {
		scholarshipPct = 0
	}
	if scholarshipPct > 100 {
		scholarshipPct = 100
	}

	fundingType := strings.TrimSpace(plan.FundingType)
	if fundingType == "" {
		fundingType = "Self-Sponsored"
	}

	costSharingCovered := roundCurrency(tuitionFee * costSharingPct / 100)
	remainingAfterCostSharing := math.Max(0, totalBilled-costSharingCovered)
	scholarshipDiscount := roundCurrency(remainingAfterCostSharing * scholarshipPct / 100)
	netPayable := roundCurrency(math.Max(0, totalBilled-costSharingCovered-scholarshipDiscount))

	var totalPaid float64
	hasPending := false
	for _, tx := range transactions {
		switch tx.Status {
		case "Completed":
			totalPaid += tx.Amount
		case "Pending Verification":
			hasPending = true
		}
	}
	totalPaid = roundCurrency(totalPaid)
	currentBalance := roundCurrency(math.Max(0, netPayable-totalPaid))

	status := "Pending Payment"
	if netPayable == 0 {
		status = "Covered (" + fundingType + ")"
	} else if currentBalance == 0 {
		status = "Cleared"
	} else if hasPending {
		status = "Pending Verification"
	}

	return domain.TuitionStatement{
		StudentID:           studentID,
		StudentName:         studentName,
		Department:          department,
		FundingType:         fundingType,
		CostSharingPct:      costSharingPct,
		ScholarshipPct:      scholarshipPct,
		PaymentsEnabled:     settings.PaymentsEnabled,
		TotalCredits:        totalCredits,
		RatePerCredit:       ratePerCredit,
		TuitionFee:          tuitionFee,
		RegistrationFee:     registrationFee,
		TechFee:             techFee,
		TotalBilled:         totalBilled,
		CostSharingCovered:  costSharingCovered,
		ScholarshipDiscount: scholarshipDiscount,
		NetPayable:          netPayable,
		TotalPaid:           totalPaid,
		CurrentBalance:      currentBalance,
		Status:              status,
		Transactions:        transactions,
	}
}
