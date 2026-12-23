import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'tests',testMatch:'*.spec.ts',workers:1,use:{baseURL:'http://127.0.0.1:5191',channel:'chrome',trace:'retain-on-failure'},webServer:{command:'node scripts/local.mjs --test',url:'http://127.0.0.1:5191',reuseExistingServer:false}})
