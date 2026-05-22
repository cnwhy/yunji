import { DataService, UserService } from '~/services'
import { useRequestFetch } from '#app'


export const useDataService = () => {
    const dataService = new DataService(useRequestFetch())
    const userService = new UserService(useRequestFetch())
    return {
        dataService,
        userService
    }
}

