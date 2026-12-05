import { configureStore, combineReducers } from '@reduxjs/toolkit'
import { apiSlice } from './api/apiSlice'
import { superfacilityApiSlice } from './api/sfapiSlice'
import authReducer from '../slices/authSlice'
import jobEventsReducer from '../slices/jobEventsSlice'
import { createDiagnosticsIdentityMiddleware } from './diagnosticsMiddleware'

export const rootReducer = combineReducers({
  [apiSlice.reducerPath]: apiSlice.reducer,

  [superfacilityApiSlice.reducerPath]: superfacilityApiSlice.reducer,
  auth: authReducer,
  jobEvents: jobEventsReducer
})

export const setupStore = (preloadedState?: Partial<RootState>) => {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: {
          ignoredActions: ['api/executeQuery/fulfilled'],
          ignoredActionPaths: [
            'payload',
            'meta.baseQueryMeta',
            'meta.arg.originalArgs'
          ],
          ignoredPaths: ['api.queries']
        }
      }).concat(
        apiSlice.middleware,
        superfacilityApiSlice.middleware,
        createDiagnosticsIdentityMiddleware()
      ),
    preloadedState,
    devTools: true
  })
}

export type RootState = ReturnType<typeof rootReducer>
export type AppStore = ReturnType<typeof setupStore>
export type AppDispatch = AppStore['dispatch']
