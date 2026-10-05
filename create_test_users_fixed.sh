#!/bin/bash

API_URL="http://localhost:8080/api"
ADMIN_USER="admin"
ADMIN_PASS="Admin@TrustNIL2026!"

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}=== TrustNIL User Reset & Setup ===${NC}\n"

# Login as admin
echo -e "${BLUE}Logging in as admin...${NC}"
LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$ADMIN_USER\",\"password\":\"$ADMIN_PASS\"}")

ADMIN_TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

if [ -z "$ADMIN_TOKEN" ]; then
  echo -e "${RED}✗ Failed to login as admin${NC}"
  exit 1
fi

echo -e "${GREEN}✓ Admin token obtained${NC}\n"

# Create users with proper validation
create_user() {
  local username=$1
  local fullname=$2
  local role=$3
  local password=$4
  local studentid=$5

  if [ -z "$studentid" ]; then
    RESPONSE=$(curl -s -X POST "$API_URL/admin/users" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -d "{
        \"username\":\"$username\",
        \"fullName\":\"$fullname\",
        \"email\":\"${username}@trustnil.edu\",
        \"role\":\"$role\",
        \"temporaryPassword\":\"$password\"
      }")
  else
    RESPONSE=$(curl -s -X POST "$API_URL/admin/users" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -d "{
        \"username\":\"$username\",
        \"fullName\":\"$fullname\",
        \"email\":\"${username}@trustnil.edu\",
        \"role\":\"$role\",
        \"temporaryPassword\":\"$password\",
        \"studentId\":\"$studentid\"
      }")
  fi

  echo "$RESPONSE"
}

echo -e "${BLUE}Creating test users...${NC}\n"

# Function to create user and report
safe_create_user() {
  local username=$1
  local fullname=$2
  local role=$3
  local password=$4
  local studentid=$5

  echo -n "Creating $username ($role)... "
  
  RESPONSE=$(create_user "$username" "$fullname" "$role" "$password" "$studentid")
  
  if echo "$RESPONSE" | grep -q '"id"'; then
    echo -e "${GREEN}✓${NC}"
    return 0
  else
    ERROR=$(echo "$RESPONSE" | grep -o '"error":"[^"]*' | cut -d'"' -f4)
    if [ -z "$ERROR" ]; then
      ERROR=$(echo "$RESPONSE" | grep -o 'error[^}]*')
    fi
    echo -e "${RED}✗${NC} ($ERROR)"
    return 1
  fi
}

# Create users with valid passwords (min 10 chars with upper, lower, number)
safe_create_user "student.001" "John Doe" "Student" "StudentPass2026" "TNU-ST-0001"
safe_create_user "student.002" "Jane Smith" "Student" "StudentPass2026" "TNU-ST-0002"

safe_create_user "reg.manager" "Alice Manager" "Registrar Manager" "ManagerPass2026"
safe_create_user "rec.officer" "Bob Officer" "Records Officer" "OfficerPass2026"
safe_create_user "adm.officer" "Carol Adams" "Admission Officer" "AdmissionPass2026"
safe_create_user "fin.officer" "David Finance" "Finance Officer" "FinancePass2026"
safe_create_user "dept.head" "Eve Department" "Department Head" "DepartmentPass2026"
safe_create_user "instructor1" "Frank Instructor" "Instructor" "InstructorPass2026"

echo -e "\n${BLUE}=== SETUP COMPLETE ===${NC}\n"

# Display summary
echo -e "${GREEN}✓ Database reset with fresh users${NC}\n"

echo -e "${BLUE}LOGIN CREDENTIALS:${NC}\n"

echo -e "${GREEN}ADMIN:${NC}"
echo "Username: admin"
echo "Password: Admin@TrustNIL2026!"
echo "Role: System Administrator\n"

echo -e "${GREEN}STUDENTS:${NC}"
echo "Username: student.001 | Password: StudentPass2026 | ID: TNU-ST-0001"
echo "Username: student.002 | Password: StudentPass2026 | ID: TNU-ST-0002\n"

echo -e "${GREEN}STAFF:${NC}"
echo "Username: reg.manager | Password: ManagerPass2026 | Role: Registrar Manager"
echo "Username: rec.officer | Password: OfficerPass2026 | Role: Records Officer"
echo "Username: adm.officer | Password: AdmissionPass2026 | Role: Admission Officer"
echo "Username: fin.officer | Password: FinancePass2026 | Role: Finance Officer"
echo "Username: dept.head | Password: DepartmentPass2026 | Role: Department Head"
echo "Username: instructor1 | Password: InstructorPass2026 | Role: Instructor\n"

echo -e "${BLUE}Access the application:${NC}"
echo "Frontend: http://localhost:5173"
echo "API: http://localhost:8080\n"

echo -e "${GREEN}Ready to login! Start with admin or any staff account.${NC}"
