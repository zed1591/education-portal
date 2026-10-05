#!/bin/bash

API_URL="http://localhost:8080/api"
ADMIN_USER="admin"
ADMIN_PASS="Admin@TrustNIL2026!"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== TrustNIL User Setup ===${NC}\n"

# Step 1: Login as admin
echo -e "${BLUE}Step 1: Logging in as admin...${NC}"
LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$ADMIN_USER\",\"password\":\"$ADMIN_PASS\"}")

ADMIN_TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

if [ -z "$ADMIN_TOKEN" ]; then
  echo "Failed to login as admin"
  echo "Response: $LOGIN_RESPONSE"
  exit 1
fi

echo -e "${GREEN}✓ Admin logged in successfully${NC}\n"

# Step 2: Create test users
echo -e "${BLUE}Step 2: Creating test users...${NC}\n"

# Function to create user
create_user() {
  local username=$1
  local fullname=$2
  local role=$3
  local password=$4
  local department=$5

  RESPONSE=$(curl -s -X POST "$API_URL/admin/users" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $ADMIN_TOKEN" \
    -d "{
      \"username\":\"$username\",
      \"fullName\":\"$fullname\",
      \"email\":\"$username@trustnil.edu\",
      \"role\":\"$role\",
      \"temporaryPassword\":\"$password\",
      \"department\":\"$department\"
    }")

  echo "$RESPONSE"
}

# Create users array
declare -a USERS=(
  "student.001|Student One|Student|Student@2026"
  "student.002|Student Two|Student|Student@2026"
  "registrar.manager|Registrar Manager|Registrar Manager|Manager@2026"
  "records.officer|Records Officer|Records Officer|Officer@2026"
  "admission.officer|Admission Officer|Admission Officer|Officer@2026"
  "finance.officer|Finance Officer|Finance Officer|Officer@2026|"
  "department.head|Department Head|Department Head|Head@2026|Software Engineering"
  "instructor.001|Instructor One|Instructor|Instructor@2026|Software Engineering"
)

# Create each user
for user_config in "${USERS[@]}"; do
  IFS='|' read -r username fullname role password department <<< "$user_config"
  
  echo -e "Creating: ${BLUE}$username${NC} ($role)"
  
  if [ -z "$department" ]; then
    RESPONSE=$(create_user "$username" "$fullname" "$role" "$password" "")
  else
    RESPONSE=$(create_user "$username" "$fullname" "$role" "$password" "$department")
  fi
  
  if echo "$RESPONSE" | grep -q '"id"'; then
    echo -e "${GREEN}✓ Created: $username${NC}\n"
  else
    echo -e "Response: $RESPONSE\n"
  fi
done

echo -e "${GREEN}=== User Setup Complete ===${NC}\n"

# Display credentials
echo -e "${BLUE}=== LOGIN CREDENTIALS ===${NC}\n"

echo -e "${GREEN}ADMIN ACCOUNT:${NC}"
echo "Username: admin"
echo "Password: Admin@TrustNIL2026!\n"

echo -e "${GREEN}STUDENT ACCOUNTS:${NC}"
echo "Username: student.001 | Password: Student@2026"
echo "Username: student.002 | Password: Student@2026\n"

echo -e "${GREEN}STAFF ACCOUNTS:${NC}"
echo "Username: registrar.manager | Password: Manager@2026 (Role: Registrar Manager)"
echo "Username: records.officer | Password: Officer@2026 (Role: Records Officer)"
echo "Username: admission.officer | Password: Officer@2026 (Role: Admission Officer)"
echo "Username: finance.officer | Password: Officer@2026 (Role: Finance Officer)"
echo "Username: department.head | Password: Head@2026 (Role: Department Head)"
echo "Username: instructor.001 | Password: Instructor@2026 (Role: Instructor)\n"

echo -e "${BLUE}Access at: http://localhost:5173${NC}"
