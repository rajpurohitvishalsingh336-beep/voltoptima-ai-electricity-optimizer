# Database Entity-Relationship (ERD) Specification

```mermaid
erDiagram
    PROFILES ||--o{ HOUSEHOLDS : owns
    PROFILES ||--o{ ELECTRICITY_BILLS : uploads
    PROFILES ||--o{ APPLIANCES : registers
    PROFILES ||--o{ CONSUMPTION_ANOMALIES : alerts
    PROFILES ||--o{ CONSUMPTION_FORECASTS : receives
    PROFILES ||--o{ CHAT_HISTORY : logs
    COMMUNITIES ||--o{ COMMUNITY_MEMBERS : includes
    COMMUNITIES ||--o{ COMMUNITY_CHALLENGES : hosts
    
    PROFILES {
        uuid id PK
        string email
        string full_name
        string role
        timestamp created_at
    }
    
    HOUSEHOLDS {
        uuid id PK
        uuid user_id FK
        string state
        string electricity_provider
        numeric monthly_budget
        numeric sanctioned_load_kw
    }
    
    ELECTRICITY_BILLS {
        uuid id PK
        uuid user_id FK
        integer bill_month
        integer bill_year
        numeric previous_reading
        numeric current_reading
        numeric units_consumed
        numeric total_amount
        numeric fixed_charges
        numeric energy_charges
        numeric electricity_duty_tax
        boolean is_verified
    }
    
    APPLIANCES {
        uuid id PK
        uuid user_id FK
        string name
        string category
        integer quantity
        numeric rated_wattage
        numeric daily_usage_hours
        numeric duty_cycle
        numeric estimated_monthly_kwh
        numeric estimated_monthly_cost
    }
    
    CONSUMPTION_ANOMALIES {
        uuid id PK
        uuid user_id FK
        uuid bill_id FK
        string anomaly_type
        string severity
        numeric metric_value
        numeric baseline_value
        string statistical_method
    }
    
    CONSUMPTION_FORECASTS {
        uuid id PK
        uuid user_id FK
        string model_name
        numeric predicted_units
        numeric predicted_bill_amount
        numeric eval_mae
        numeric eval_rmse
    }
```
